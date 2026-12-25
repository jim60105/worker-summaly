import * as cheerio from 'cheerio';
import type { GeneralScrapingOptions } from '@/general.js';
import { StatusError } from '@/utils/status-error.js';
import { decodeHtml } from '@/utils/encoding.js';

// Constants - hardcoded version instead of reading from package.json
export const DEFAULT_RESPONSE_TIMEOUT = 20 * 1000;
export const DEFAULT_OPERATION_TIMEOUT = 60 * 1000;
export const DEFAULT_MAX_RESPONSE_SIZE = 10 * 1024 * 1024;
// Default User-Agent string mimicking an iPad Safari browser
// https://github.com/yt-dlp/yt-dlp/blob/27afb31edc492cb079f9bce9773498d08e568ff3/yt_dlp/extractor/youtube/_base.py#L290
export const DEFAULT_BOT_UA = 'Mozilla/5.0 (iPad; CPU OS 16_7_10 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1,gzip(gfe)';

// Some preview services only answer known link preview crawlers and redirect everyone else to the original site
export const PREVIEW_CRAWLER_UA = 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)';

export type FetchOptions = {
	url: string;
	method: 'GET' | 'POST' | 'HEAD';
	body?: string;
	headers: Record<string, string | undefined>;
	followRedirects?: boolean;
	typeFilter?: RegExp;
	responseTimeout?: number;
	operationTimeout?: number;
	contentLengthLimit?: number;
	contentLengthRequired?: boolean;
};

type Timeout = {
	signal: AbortSignal;
	clear: () => void;
};

/**
 * Start a timeout. 0 means no timeout.
 */
function startTimeout(ms: number): Timeout {
	const controller = new AbortController();
	const timeoutId = ms > 0
		? setTimeout(() => controller.abort(new Error(`Request timeout after ${ms}ms`)), ms)
		: undefined;

	return {
		signal: controller.signal,
		clear: () => clearTimeout(timeoutId),
	};
}

/**
 * Run a whole operation (request and body) under the operation timeout
 */
async function withOperationTimeout<T>(args: FetchOptions, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
	const operation = startTimeout(args.operationTimeout ?? DEFAULT_OPERATION_TIMEOUT);
	try {
		return await run(operation.signal);
	} finally {
		operation.clear();
	}
}

/**
 * Make an HTTP request using native fetch API.
 * The timeouts only cover the response headers; use getBody() when the body is needed as well.
 */
export async function getResponse(args: FetchOptions): Promise<Response> {
	return await withOperationTimeout(args, signal => sendRequest(args, signal));
}

/**
 * Make an HTTP request and read its body, both within the operation timeout and the size limit
 */
async function getBody(args: FetchOptions): Promise<{ response: Response; body: Uint8Array }> {
	return await withOperationTimeout(args, async (signal) => {
		const response = await sendRequest(args, signal);
		const body = await readBody(args, response, signal);
		return { response, body };
	});
}

async function readBody(args: FetchOptions, response: Response, signal: AbortSignal): Promise<Uint8Array> {
	if (!response.body) return new Uint8Array();

	const maxSize = args.contentLengthLimit ?? DEFAULT_MAX_RESPONSE_SIZE;
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;

	// Canceling the reader settles a pending read()
	const cancel = () => {
		reader.cancel().catch(() => {});
	};
	signal.addEventListener('abort', cancel);

	try {
		for (;;) {
			const { done, value } = await reader.read();
			signal.throwIfAborted();
			if (done) break;

			size += value.byteLength;
			if (size > maxSize) {
				cancel();
				throw new Error(`maxSize exceeded (${size} > ${maxSize}) on response`);
			}
			chunks.push(value);
		}
	} catch (e) {
		// The Workers runtime rejects a canceled read() with an error of its own
		const error = signal.aborted ? signal.reason : e;
		console.error({
			event: 'http_body_error',
			url: args.url,
			method: args.method,
			receivedBytes: size,
			error: error instanceof Error ? error.message : String(error),
		});
		throw error;
	} finally {
		signal.removeEventListener('abort', cancel);
	}

	const body = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) {
		body.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return body;
}

async function sendRequest(args: FetchOptions, operationSignal: AbortSignal): Promise<Response> {
	const responseTimeout = startTimeout(args.responseTimeout ?? 0);
	const signal = AbortSignal.any([operationSignal, responseTimeout.signal]);

	try {
		// Filter out undefined headers
		const headers: Record<string, string> = {};
		for (const [key, value] of Object.entries(args.headers)) {
			if (value !== undefined) {
				headers[key] = value;
			}
		}

		console.debug({
			event: 'http_request_start',
			url: args.url,
			method: args.method,
			responseTimeoutMs: args.responseTimeout,
			operationTimeoutMs: args.operationTimeout ?? DEFAULT_OPERATION_TIMEOUT,
		});

		const response = await fetch(args.url, {
			method: args.method,
			headers,
			body: args.body,
			signal,
			// An unfollowed redirect is rejected by the status check below
			redirect: args.followRedirects === false ? 'manual' : 'follow',
		});

		// Check HTTP status code
		if (!response.ok) {
			console.warn({
				event: 'http_response_error',
				url: args.url,
				method: args.method,
				status: response.status,
				statusText: response.statusText,
			});
			throw new StatusError(
				`${response.status} ${response.statusText}`,
				response.status,
				response.statusText,
			);
		}

		// Check content-type
		const contentType = response.headers.get('content-type');
		if (args.typeFilter && contentType && !contentType.match(args.typeFilter)) {
			console.warn({
				event: 'http_response_type_rejected',
				url: args.url,
				method: args.method,
				contentType,
				expectedPattern: args.typeFilter.toString(),
			});
			throw new Error(`Rejected by type filter ${contentType}`);
		}

		// Check content-length
		const contentLength = response.headers.get('content-length');
		if (contentLength) {
			const maxSize = args.contentLengthLimit ?? DEFAULT_MAX_RESPONSE_SIZE;
			const size = Number(contentLength);
			if (size > maxSize) {
				console.warn({
					event: 'http_response_size_exceeded',
					url: args.url,
					method: args.method,
					contentLength: size,
					maxSize,
				});
				throw new Error(`maxSize exceeded (${size} > ${maxSize}) on response`);
			}
		} else if (args.contentLengthRequired) {
			console.warn({
				event: 'http_response_missing_content_length',
				url: args.url,
				method: args.method,
			});
			throw new Error('content-length required');
		}

		console.debug({
			event: 'http_response_success',
			url: args.url,
			method: args.method,
			status: response.status,
			contentType,
			contentLength: contentLength ? Number(contentLength) : null,
		});

		return response;
	} catch (error) {
		if (signal.aborted) {
			console.error({
				event: 'http_request_timeout',
				url: args.url,
				method: args.method,
				error: signal.reason instanceof Error ? signal.reason.message : String(signal.reason),
			});
			throw signal.reason;
		}

		// Don't double-log errors we already logged
		if (!(error instanceof StatusError)) {
			console.error({
				event: 'http_request_error',
				url: args.url,
				method: args.method,
				error: error instanceof Error ? error.message : String(error),
			});
		}

		throw error;
	} finally {
		responseTimeout.clear();
	}
}

/**
 * Fetch and parse HTML content
 */
export async function scraping(url: string, opts?: GeneralScrapingOptions) {
	const { response, body: rawBody } = await getBody({ ...getFetchOptions(url, opts), method: 'GET' });
	const { text: body, encoding } = decodeHtml(rawBody, response.headers.get('content-type'));
	const $ = cheerio.load(body);

	console.debug({
		event: 'scraping_complete',
		url,
		encoding,
		bodyLength: body.length,
	});

	return {
		body,
		$,
		response,
	};
}

/**
 * Options of the page request that also apply to its related requests, such as oEmbed and the favicon
 */
export type SubRequestOptions = Pick<GeneralScrapingOptions, 'userAgent' | 'responseTimeout' | 'operationTimeout' | 'contentLengthLimit'>;

/**
 * Simple GET request returning text
 */
export async function get(url: string, opts?: SubRequestOptions): Promise<string> {
	const { body } = await getBody({
		url,
		method: 'GET',
		headers: {
			'accept': '*/*',
			'user-agent': opts?.userAgent ?? DEFAULT_BOT_UA,
		},
		responseTimeout: opts?.responseTimeout,
		operationTimeout: opts?.operationTimeout,
		contentLengthLimit: opts?.contentLengthLimit,
	});

	return new TextDecoder().decode(body);
}

/**
 * HEAD request to get headers
 */
export async function head(url: string, opts?: SubRequestOptions): Promise<Response> {
	return await getResponse({
		url,
		method: 'HEAD',
		headers: {
			'accept': '*/*',
			'user-agent': opts?.userAgent ?? DEFAULT_BOT_UA,
		},
		responseTimeout: opts?.responseTimeout,
		operationTimeout: opts?.operationTimeout,
		// There is no body to limit
		contentLengthLimit: Number.POSITIVE_INFINITY,
	});
}

/**
 * Get options for general scraping
 */
export function getFetchOptions(url: string, opts?: GeneralScrapingOptions): Omit<FetchOptions, 'method'> {
	return {
		url,
		headers: {
			'accept': 'text/html,application/xhtml+xml',
			'user-agent': opts?.userAgent ?? DEFAULT_BOT_UA,
			'accept-language': opts?.lang ?? undefined,
		},
		followRedirects: opts?.followRedirects,
		typeFilter: /^(text\/html|application\/xhtml\+xml)/,
		responseTimeout: opts?.responseTimeout,
		operationTimeout: opts?.operationTimeout,
		contentLengthLimit: opts?.contentLengthLimit,
		contentLengthRequired: opts?.contentLengthRequired,
	};
}
