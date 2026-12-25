/**
 * Steam Workshop Plugin Tests
 */

import { describe, test, expect } from 'vitest';
import {
	useMockFetch,
	setupMockJsonResponse,
	setupMockStatusResponse,
} from '../utils/test-utils.js';
import { stripBBCode, test as testUrl, summarize } from '@/plugins/steam-workshop.js';

// Enable mock fetch for all tests
useMockFetch();

const API_URL = 'https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/';
const ITEM = new URL('https://steamcommunity.com/sharedfiles/filedetails/?id=3828686379');

const setupItem = (file: object) => setupMockJsonResponse(API_URL, { response: { publishedfiledetails: [file] } });

describe('Steam Workshop Plugin', () => {
	test('should match item URLs only', () => {
		expect(testUrl(ITEM)).toBe(true);
		expect(testUrl(new URL('https://steamcommunity.com/workshop/filedetails/?id=1&searchtext=x'))).toBe(true);
		expect(testUrl(new URL('https://steamcommunity.com/sharedfiles/filedetails/'))).toBe(false);
		expect(testUrl(new URL('https://steamcommunity.com/id/someone'))).toBe(false);
	});

	test('should summarize an item', async () => {
		setupItem({
			result: 1,
			title: 'Some mod',
			description: '[h1]Hello[/h1]\n[b]World[/b]',
			preview_url: 'https://images.steamusercontent.com/ugc/1/2/',
			banned: 0,
		});

		expect(await summarize(ITEM)).toMatchObject({
			title: 'Some mod',
			description: 'Hello\n\nWorld',
			thumbnail: 'https://images.steamusercontent.com/ugc/1/2/',
			thumbnailStyle: 'summary_large_image',
			sitename: 'Steam Workshop',
		});
	});

	test('should return null for missing and banned items, and when the API fails', async () => {
		setupItem({ publishedfileid: '1', result: 9 });
		expect(await summarize(ITEM)).toBeNull();

		setupItem({ result: 1, title: 'Banned', banned: 1 });
		expect(await summarize(ITEM)).toBeNull();

		setupMockStatusResponse(API_URL, 500);
		expect(await summarize(ITEM)).toBeNull();
	});

	test.each([
		['[url=https://example.com]link[/url] and [i]text[/i]', 'link and text'],
		['before [img]https://example.com/a.png[/img] after', 'before  after'],
		['[list][*]one[*]two[/list]', '• one\n• two'],
		['[WIP] my mod [1.7]', '[WIP] my mod [1.7]'],
	])('should strip BBCode from %s', (input, expected) => {
		expect(stripBBCode(input)).toBe(expected);
	});
});
