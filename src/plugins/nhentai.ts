import type Summary from '@/summary.js';
import type { GeneralScrapingOptions } from '@/general.js';
import { get } from '@/utils/fetch.js';
import { clip } from '@/utils/clip.js';
import { formatGalleryTags } from '@/utils/gallery-tags.js';

export const name = 'nhentai';

interface NhentaiGallery {
	id: number;
	title: {
		english?: string | null;
		japanese?: string | null;
		pretty?: string | null;
	};
	tags: Array<{ type: string; name: string }>;
	num_pages: number;
	num_favorites: number;
	pages: Array<{ path: string }>;
}

const GALLERY_PATH = /^\/g\/(\d+)(\/\d+)?\/?$/;

export function test(url: URL): boolean {
	return (url.hostname === 'nhentai.net' || url.hostname === 'www.nhentai.net') &&
		GALLERY_PATH.test(url.pathname);
}

export async function summarize(url: URL, opts?: GeneralScrapingOptions): Promise<Summary | null> {
	const galleryId = GALLERY_PATH.exec(url.pathname)?.[1];
	if (!galleryId) return null;

	try {
		const gallery = JSON.parse(await get(`https://nhentai.net/api/v2/galleries/${galleryId}`, opts)) as NhentaiGallery;
		return buildSummary(gallery);
	} catch (error) {
		console.error({
			event: 'plugin_error',
			plugin: 'nhentai',
			galleryId,
			error: error instanceof Error ? error.message : String(error),
		});
		return null;
	}
}

function buildSummary(gallery: NhentaiGallery): Summary {
	const category = gallery.tags.find(tag => tag.type === 'category')?.name;
	const tags = gallery.tags
		.filter(tag => tag.type !== 'category')
		.map(tag => ({ namespace: tag.type, name: tag.name }));

	const description = [
		`類別: ${category ?? '未知'}`,
		`收藏: ${gallery.num_favorites}`,
		`頁數: ${gallery.num_pages}`,
		'',
		...formatGalleryTags(tags),
	].join('\n');

	const firstPage = gallery.pages.at(0)?.path;

	return {
		title: gallery.title.japanese || gallery.title.english || gallery.title.pretty || `nHentai #${gallery.id}`,
		icon: 'https://nhentai.net/favicon.ico',
		description: clip(description, 300),
		thumbnail: firstPage ? new URL(firstPage, 'https://i.nhentai.net/').href : null,
		thumbnailStyle: null,
		sitename: 'nHentai',
		player: { url: null, width: null, height: null, allow: [] },
		sensitive: true, // nHentai content is always sensitive
		activityPub: null,
		fediverseCreator: null,
	};
}
