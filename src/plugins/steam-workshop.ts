import type Summary from '@/summary.js';
import type { GeneralScrapingOptions } from '@/general.js';
import { getResponse, DEFAULT_BOT_UA } from '@/utils/fetch.js';
import { clip } from '@/utils/clip.js';

export const name = 'steam-workshop';

const API_URL = 'https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/';

interface PublishedFileDetailsResponse {
	response: {
		publishedfiledetails?: Array<{
			// 1 = OK. The other fields are missing for any other result
			result: number;
			title?: string;
			description?: string;
			preview_url?: string;
			banned?: number;
		}>;
	};
}

export function test(url: URL): boolean {
	return url.hostname === 'steamcommunity.com' &&
		/^\/(sharedfiles|workshop)\/filedetails\/?$/.test(url.pathname) &&
		/^\d+$/.test(url.searchParams.get('id') ?? '');
}

export async function summarize(url: URL, opts?: GeneralScrapingOptions): Promise<Summary | null> {
	const fileId = url.searchParams.get('id');
	if (!fileId) return null;

	try {
		const response = await getResponse({
			url: API_URL,
			method: 'POST',
			headers: {
				'accept': 'application/json',
				'content-type': 'application/x-www-form-urlencoded',
				'user-agent': opts?.userAgent ?? DEFAULT_BOT_UA,
			},
			body: new URLSearchParams({ 'itemcount': '1', 'publishedfileids[0]': fileId }).toString(),
			responseTimeout: opts?.responseTimeout,
			operationTimeout: opts?.operationTimeout,
		});
		const data = await response.json() as PublishedFileDetailsResponse;
		const file = data.response.publishedfiledetails?.[0];

		if (file?.result !== 1 || !file.title || file.banned) {
			console.warn({
				event: 'plugin_api_error',
				plugin: 'steam-workshop',
				fileId,
				result: file?.result,
			});
			return null;
		}

		const description = stripBBCode(file.description ?? '');

		return {
			title: file.title,
			icon: 'https://steamcommunity.com/favicon.ico',
			description: description ? clip(description, 300) : null,
			thumbnail: file.preview_url || null,
			thumbnailStyle: 'summary_large_image',
			sitename: 'Steam Workshop',
			player: { url: null, width: null, height: null, allow: [] },
			sensitive: false,
			activityPub: null,
			fediverseCreator: null,
		};
	} catch (error) {
		console.error({
			event: 'plugin_error',
			plugin: 'steam-workshop',
			fileId,
			error: error instanceof Error ? error.message : String(error),
		});
		return null;
	}
}

/**
 * Turn Steam's BBCode into plain text. Unknown tags are kept, because they may just be text in brackets.
 */
export function stripBBCode(text: string): string {
	return text
		.replace(/\[img\b[^\]\n]*\][^[\n]*(\[\/img\])?/gi, '')
		.replace(/\[\*\]/g, '\n• ')
		.replace(/\[\/?(h[1-6]|p|quote|code|list|olist|table|tr|th|td|hr|br)([= ][^\]\n]*)?\]/gi, '\n')
		.replace(/\[\/?(b|i|u|s|strike|spoiler|noparse|url|previewyoutube|emoticon)([= ][^\]\n]*)?\]/gi, '')
		.replace(/[ \t]*\n[ \t]*/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}
