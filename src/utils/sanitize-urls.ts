import type Summary from '@/summary.js';

const WEB_PROTOCOLS = ['http:', 'https:'];

/** Returns the value if it is an absolute http(s) URL, otherwise null */
function webUrl(value: string | null): string | null {
	if (value === null) return null;
	try {
		return WEB_PROTOCOLS.includes(new URL(value).protocol) ? value : null;
	} catch {
		return null;
	}
}

/** Returns the value if it is an absolute http(s) URL or an image data URL, otherwise null */
function imageUrl(value: string | null): string | null {
	if (value !== null && /^data:image\//i.test(value)) return value;
	return webUrl(value);
}

/**
 * Drop URLs with unsafe schemes such as `javascript:`.
 * Clients load the player URL into an iframe and show the icon and thumbnail as images.
 */
export function sanitizeUrls<T extends Summary>(summary: T): T {
	return {
		...summary,
		icon: imageUrl(summary.icon),
		thumbnail: imageUrl(summary.thumbnail),
		player: { ...summary.player, url: webUrl(summary.player.url) },
		activityPub: webUrl(summary.activityPub),
	};
}
