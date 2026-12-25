import type Summary from '@/summary.js';
import type { GeneralScrapingOptions } from '@/general.js';
import { general } from '@/general.js';
import { PREVIEW_CRAWLER_UA } from '@/utils/fetch.js';

export const name = 'facebook';

const FACEBOOK_HOSTS = ['www.facebook.com', 'facebook.com', 'm.facebook.com'];
const PREVIEW_HOST = 'facebed.com';

const POST_PATHS = [
	/^\/share\/([pvr]\/)?[\w-]{3,}\/?$/,
	/^\/reel\/[\w-]+\/?$/,
	/^\/groups\/[^/]+\/(posts|permalink)\/[\w-]+\/?$/,
	/^\/[^/]+\/(posts|videos)\/([^/]+\/)?[\w-]+\/?$/,
];

// Pages whose post ID is in the query string
const POST_QUERIES: Record<string, string[]> = {
	'/watch': ['v'],
	'/photo': ['fbid'],
	'/photo.php': ['fbid'],
	'/permalink.php': ['story_fbid', 'id'],
	'/story.php': ['story_fbid', 'id'],
};

function getPostQuery(url: URL): string[] | undefined {
	const keys = POST_QUERIES[url.pathname.replace(/\/$/, '')] as string[] | undefined;
	return keys?.every(key => url.searchParams.has(key)) ? keys : undefined;
}

export function test(url: URL): boolean {
	return FACEBOOK_HOSTS.includes(url.hostname) &&
		(POST_PATHS.some(path => path.test(url.pathname)) || getPostQuery(url) !== undefined);
}

export async function summarize(url: URL, opts?: GeneralScrapingOptions): Promise<Summary | null> {
	// Leave out the tracking parameters
	const previewUrl = new URL(url.pathname, `https://${PREVIEW_HOST}`);
	for (const key of getPostQuery(url) ?? []) {
		previewUrl.searchParams.set(key, url.searchParams.get(key) ?? '');
	}

	try {
		const result = await general(
			previewUrl,
			{ ...opts, userAgent: PREVIEW_CRAWLER_UA },
			finalUrl => finalUrl.hostname.replace(/^www\./, '') === PREVIEW_HOST,
		);

		// This is what facebed answers for posts that are missing or not public
		if (!result?.title || /^log in or sign up to view/i.test(result.title)) return null;

		return {
			...result,
			icon: 'https://www.facebook.com/favicon.ico',
			sitename: 'Facebook',
		};
	} catch (error) {
		console.error({
			event: 'plugin_error',
			plugin: 'facebook',
			url: url.href,
			error: error instanceof Error ? error.message : String(error),
		});
		return null;
	}
}
