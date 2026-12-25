import type Summary from '@/summary.js';
import { clip } from '@/utils/clip.js';
import { formatGalleryTags } from '@/utils/gallery-tags.js';

export const name = 'ehentai';

interface EHentaiApiResponse {
	gmetadata: Array<{
		gid: number;
		token: string;
		title: string;
		title_jpn: string;
		category: string;
		thumb: string;
		uploader: string;
		posted: string;
		filecount: string;
		rating: string;
		tags: string[];
	}>;
}

export function test(url: URL): boolean {
	if (url.hostname !== 'e-hentai.org' && url.hostname !== 'exhentai.org') {
		return false;
	}
	return /^\/g\/\d+\/[a-z0-9]+\/?$/.test(url.pathname);
}

function buildSummary(metadata: EHentaiApiResponse['gmetadata'][0]): Summary {
	const tags = metadata.tags.map(tag => {
		const separator = tag.indexOf(':');
		return separator === -1
			? { namespace: 'misc', name: tag }
			: { namespace: tag.slice(0, separator), name: tag.slice(separator + 1) };
	});

	// Combine description
	const description = [
		`類別: ${metadata.category}`,
		`評分: ${metadata.rating}`,
		`上傳者: ${metadata.uploader}`,
		'',
		...formatGalleryTags(tags),
	].join('\n');

	return {
		title: metadata.title_jpn || metadata.title,
		icon: 'https://e-hentai.org/favicon.ico',
		description: clip(description, 300),
		thumbnail: metadata.thumb,
		thumbnailStyle: null,
		sitename: 'E-Hentai',
		player: { url: null, width: null, height: null, allow: [] },
		sensitive: true, // E-Hentai content is always sensitive
		activityPub: null,
		fediverseCreator: null,
	};
}

export async function summarize(url: URL): Promise<Summary | null> {
	const match = url.pathname.match(/^\/g\/(\d+)\/([a-z0-9]+)/);
	if (!match) return null;

	const [, galleryIdStr, galleryToken] = match;
	const galleryId = parseInt(galleryIdStr, 10);

	try {
		const response = await fetch('https://api.e-hentai.org/api.php', {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({
				method: 'gdata',
				gidlist: [[galleryId, galleryToken]],
				namespace: 1,
			}),
			signal: AbortSignal.timeout(3000),
		});

		if (!response.ok) {
			console.warn({
				event: 'plugin_api_error',
				plugin: 'ehentai',
				galleryId,
				galleryToken,
				status: response.status,
			});
			return null;
		}

		const data = await response.json() as EHentaiApiResponse;

		// eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
		if (!data.gmetadata || data.gmetadata.length === 0) {
			console.warn({
				event: 'plugin_api_error',
				plugin: 'ehentai',
				galleryId,
				galleryToken,
				reason: 'no_metadata_returned',
			});
			return null;
		}

		return buildSummary(data.gmetadata[0]);
	} catch (error) {
		console.error({
			event: 'plugin_error',
			plugin: 'ehentai',
			galleryId,
			galleryToken,
			error: error instanceof Error ? error.message : String(error),
		});
		return null;
	}
}
