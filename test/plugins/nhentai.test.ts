/**
 * nHentai Plugin Tests
 */

import { describe, test, expect } from 'vitest';
import {
	useMockFetch,
	setupMockJsonResponse,
	setupMockStatusResponse,
} from '../utils/test-utils.js';
import { test as testUrl, summarize } from '@/plugins/nhentai.js';

// Enable mock fetch for all tests
useMockFetch();

const gallery = {
	id: 42,
	media_id: '7',
	title: { english: 'English title', japanese: '日本語タイトル', pretty: 'Title' },
	tags: [
		{ type: 'category', name: 'doujinshi' },
		{ type: 'language', name: 'japanese' },
		{ type: 'tag', name: 'tag one' },
		{ type: 'tag', name: 'tag two' },
		{ type: 'artist', name: 'someone' },
	],
	num_pages: 20,
	num_favorites: 300,
	pages: [{ path: 'galleries/7/1.webp' }, { path: 'galleries/7/2.webp' }],
};

describe('nHentai Plugin', () => {
	test('should match gallery URLs only', () => {
		expect(testUrl(new URL('https://nhentai.net/g/42/'))).toBe(true);
		expect(testUrl(new URL('https://www.nhentai.net/g/42'))).toBe(true);
		expect(testUrl(new URL('https://nhentai.net/g/42/3/'))).toBe(true);
		expect(testUrl(new URL('https://nhentai.net/artist/someone/'))).toBe(false);
		expect(testUrl(new URL('https://example.com/g/42/'))).toBe(false);
	});

	test('should summarize a gallery and mark it as sensitive', async () => {
		setupMockJsonResponse('https://nhentai.net/api/v2/galleries/42', gallery);

		const result = await summarize(new URL('https://nhentai.net/g/42/3/'));

		expect(result).toMatchObject({
			title: '日本語タイトル',
			description: '類別: doujinshi\n收藏: 300\n頁數: 20\n\n語言: japanese\n標籤: tag one, tag two\n繪師: someone',
			thumbnail: 'https://i.nhentai.net/galleries/7/1.webp',
			sitename: 'nHentai',
			sensitive: true,
		});
	});

	test('should use the English title when there is no Japanese one', async () => {
		setupMockJsonResponse('https://nhentai.net/api/v2/galleries/42', {
			...gallery,
			title: { english: 'English title', japanese: null },
			pages: [],
		});

		const result = await summarize(new URL('https://nhentai.net/g/42/'));

		expect(result?.title).toBe('English title');
		expect(result?.thumbnail).toBeNull();
	});

	test('should return null when the API fails', async () => {
		setupMockStatusResponse('https://nhentai.net/api/v2/galleries/42', 404);

		expect(await summarize(new URL('https://nhentai.net/g/42/'))).toBeNull();
	});
});
