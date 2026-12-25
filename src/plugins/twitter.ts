import summary from '@/summary.js';
import { get } from '@/utils/fetch.js';
import { clip } from '@/utils/clip.js';

export const name = 'twitter';

/**
 * Twitter/X plugin - Extracts tweet metadata using fxtwitter and vxtwitter APIs
 * Merged with master on 2026-01-08
 */

interface FxTwitterMedia {
	mosaic?: {
		type: string;
		formats: { jpeg: string };
	};
	photos?: Array<{ type: string; url: string }>;
	videos?: Array<{ type: string; url: string; thumbnail_url?: string }>;
	all?: Array<{ type: string; url: string }>;
}

interface FxTwitterResponse {
	tweet: {
		author: {
			screen_name: string;
			name: string;
			avatar_url?: string;
		};
		url: string;
		text: string;
		created_timestamp: number;
		replies?: number;
		retweets?: number;
		likes?: number;
		possibly_sensitive?: boolean;
		quote?: {
			author: { screen_name: string };
			url: string;
			text?: string;
			possibly_sensitive?: boolean;
			media?: FxTwitterMedia;
		};
		media?: FxTwitterMedia;
	};
}

interface VxTwitterMedia {
	mediaURLs?: string[];
	combinedMediaUrl?: string | null;
	media_extended?: Array<{
		type: 'image' | 'video' | 'gif';
		url: string;
		thumbnail_url?: string;
	}>;
}

interface VxTwitterResponse extends VxTwitterMedia {
	user_screen_name: string;
	user_name: string;
	user_profile_image_url?: string;
	tweetURL: string;
	text: string;
	date_epoch: number;
	replies?: number;
	retweets?: number;
	likes?: number;
	possibly_sensitive?: boolean;
	qrt?: VxTwitterMedia & {
		user_screen_name: string;
		tweetURL: string;
		text?: string;
		possibly_sensitive?: boolean;
	} | null;
}

export function test(url: URL): boolean {
	return (url.hostname === 'x.com' || url.hostname === 'twitter.com') &&
		/^\/[A-Za-z0-9_]{1,15}\/status\/\d+/.test(url.pathname);
}

/**
 * Append the quoted tweet, whose own text may be all there is to see
 */
function buildDescription(text: string, quote?: { screenName: string; text?: string }): string {
	return clip(quote ? `${text}\n\nRT @${quote.screenName}: ${quote.text ?? ''}`.trim() : text, 300);
}

function getFxThumbnail(media?: FxTwitterMedia): string | null {
	// Prioritize mosaic (multi-photo composition)
	if (media?.mosaic?.type === 'mosaic_photo') return media.mosaic.formats.jpeg;

	const photo = media?.photos?.[0]?.url;
	if (photo) return photo.split('?')[0] + '?name=large';

	return media?.videos?.[0]?.thumbnail_url ?? null;
}

function getVxThumbnail(media?: VxTwitterMedia | null): string | null {
	if (media?.combinedMediaUrl) return media.combinedMediaUrl;

	const first = media?.media_extended?.[0];
	// The URL of a video is not an image
	if (first) return first.type === 'image' ? first.url : first.thumbnail_url ?? null;

	return media?.mediaURLs?.[0] ?? null;
}

function buildSummary(tweet: FxTwitterResponse['tweet']): summary {
	const ownThumbnail = getFxThumbnail(tweet.media);
	const quoteThumbnail = ownThumbnail ? null : getFxThumbnail(tweet.quote?.media);

	return {
		title: tweet.author.name || tweet.author.screen_name,
		icon: tweet.author.avatar_url || 'https://abs.twimg.com/favicons/twitter.2.ico',
		description: buildDescription(tweet.text, tweet.quote && {
			screenName: tweet.quote.author.screen_name,
			text: tweet.quote.text,
		}),
		thumbnail: ownThumbnail ?? quoteThumbnail,
		thumbnailStyle: null,
		sitename: 'X (Twitter)',
		player: { url: null, width: null, height: null, allow: [] },
		sensitive: tweet.possibly_sensitive || (quoteThumbnail !== null && tweet.quote?.possibly_sensitive) || false,
		activityPub: null,
		fediverseCreator: null,
	};
}

function buildSummaryFromVx(data: VxTwitterResponse): summary {
	const ownThumbnail = getVxThumbnail(data);
	const quoteThumbnail = ownThumbnail ? null : getVxThumbnail(data.qrt);

	return {
		title: data.user_name || data.user_screen_name,
		icon: data.user_profile_image_url || 'https://abs.twimg.com/favicons/twitter.2.ico',
		description: buildDescription(data.text, data.qrt ? {
			screenName: data.qrt.user_screen_name,
			text: data.qrt.text,
		} : undefined),
		thumbnail: ownThumbnail ?? quoteThumbnail,
		thumbnailStyle: null,
		sitename: 'X (Twitter)',
		player: { url: null, width: null, height: null, allow: [] },
		sensitive: data.possibly_sensitive || (quoteThumbnail !== null && data.qrt?.possibly_sensitive) || false,
		activityPub: null,
		fediverseCreator: null,
	};
}

export async function summarize(url: URL): Promise<summary | null> {
	// 1. Parse tweet ID from URL
	const pathMatch = url.pathname.match(/\/[A-Za-z0-9_]+\/status\/(\d+)/);
	if (!pathMatch) return null;
	const tweetId = pathMatch[1];

	// 2. Try fxtwitter API
	try {
		const response = await get(`https://api.fxtwitter.com/i/status/${tweetId}`);
		const data = JSON.parse(response) as FxTwitterResponse;

		if ('tweet' in data) {
			return buildSummary(data.tweet);
		}
	} catch (error) {
		console.warn({
			event: 'plugin_api_error',
			plugin: 'twitter',
			api: 'fxtwitter',
			tweetId,
			error: error instanceof Error ? error.message : String(error),
			action: 'trying_vxtwitter_fallback',
		});
	}

	// 3. Fallback: try vxtwitter API, which rejects browsers
	try {
		const response = await get(`https://api.vxtwitter.com/i/status/${tweetId}`, { userAgent: 'bot' });
		const data = JSON.parse(response) as VxTwitterResponse;
		return buildSummaryFromVx(data);
	} catch (error) {
		console.error({
			event: 'plugin_all_apis_failed',
			plugin: 'twitter',
			tweetId,
			error: error instanceof Error ? error.message : String(error),
		});
		return null;
	}
}
