import type Summary from '@/summary.js';
import type { GeneralScrapingOptions } from '@/general.js';
import { general } from '@/general.js';
import { PREVIEW_CRAWLER_UA } from '@/utils/fetch.js';

export const name = 'instagram';

const PREVIEW_HOST = 'oginstagram.com';

export function test(url: URL): boolean {
	const hostname = url.hostname;
	if (hostname !== 'www.instagram.com' && hostname !== 'instagram.com') {
		return false;
	}
	// /p/{shortcode}/, /reel/{shortcode}/ and /reels/{shortcode}/,
	// with an optional username in front and an optional media index behind
	return /^\/([\w.]+\/)?(p|reels?)\/[\w-]+(\/[1-9]\d*)?\/?$/.test(url.pathname) ||
		// /stories/{username}/{id}/
		/^\/stories\/[\w.]+\/\d+\/?$/.test(url.pathname);
}

export async function summarize(url: URL, opts?: GeneralScrapingOptions): Promise<Summary | null> {
	return await summarizeFromPreviewSite(url, opts) ?? await summarizeFromInstagram(url, opts);
}

async function summarizeFromPreviewSite(url: URL, opts?: GeneralScrapingOptions): Promise<Summary | null> {
	try {
		const result = await general(
			new URL(url.pathname, `https://${PREVIEW_HOST}`),
			{ ...opts, userAgent: PREVIEW_CRAWLER_UA },
			finalUrl => finalUrl.hostname === PREVIEW_HOST,
		);

		// Missing posts are answered with status 200 and a title such as "Post unavailable"
		if (!result?.title || /^\w+ unavailable$/i.test(result.title)) return null;

		return {
			...result,
			icon: 'https://www.instagram.com/favicon.ico',
			sitename: 'Instagram',
			// This would be the preview site's own ActivityPub object
			activityPub: null,
		};
	} catch (error) {
		logError(url, error);
		return null;
	}
}

/**
 * Instagram often answers with a login page, so this is only the last resort
 */
async function summarizeFromInstagram(url: URL, opts?: GeneralScrapingOptions): Promise<Summary | null> {
	try {
		const result = await general(url, opts);
		return result ? { ...result, sitename: 'Instagram' } : null;
	} catch (error) {
		logError(url, error);
		return null;
	}
}

function logError(url: URL, error: unknown) {
	console.error({
		event: 'plugin_error',
		plugin: 'instagram',
		url: url.href,
		error: error instanceof Error ? error.message : String(error),
	});
}
