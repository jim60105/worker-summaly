import type Summary from '@/summary.js';
import type { GeneralScrapingOptions } from '@/general.js';
import { general } from '@/general.js';
import { PREVIEW_CRAWLER_UA } from '@/utils/fetch.js';

export const name = 'threads';

const THREADS_HOSTS = ['www.threads.com', 'threads.com', 'www.threads.net', 'threads.net'];
const FALLBACK_HOST = 'fixthreads.seria.moe';

// /@{username}/post/{id}, optionally followed by a title slug, and /t/{id}
const POST_PATH = /^\/(@[\w.]+\/post|t)\/[\w-]+(\/[^/]*)?$/;
const SHARE_PATH = /^\/share\/[\w-]+\/?$/;

export function test(url: URL): boolean {
	return THREADS_HOSTS.includes(url.hostname) &&
		(POST_PATH.test(url.pathname) || SHARE_PATH.test(url.pathname));
}

// Unavailable posts, and visitors who have to log in, are redirected to another path
const isPost = (finalUrl: URL) => POST_PATH.test(finalUrl.pathname);

export async function summarize(url: URL, opts?: GeneralScrapingOptions): Promise<Summary | null> {
	const officialUrl = new URL(url.pathname, 'https://www.threads.com');
	const fallbackUrl = new URL(url.pathname, `https://${FALLBACK_HOST}`);

	return await scrape(() => general(officialUrl, opts, isPost), officialUrl) ??
		await scrape(() => general(
			fallbackUrl,
			{ ...opts, userAgent: PREVIEW_CRAWLER_UA },
			finalUrl => finalUrl.hostname === FALLBACK_HOST,
		), fallbackUrl);
}

async function scrape(run: () => Promise<Summary | null>, source: URL): Promise<Summary | null> {
	try {
		const result = await run();
		return result?.title ? { ...result, sitename: 'Threads' } : null;
	} catch (error) {
		console.error({
			event: 'plugin_error',
			plugin: 'threads',
			url: source.href,
			error: error instanceof Error ? error.message : String(error),
		});
		return null;
	}
}
