/**
 * Facebook Plugin Tests
 */

import { describe, test, expect } from 'vitest';
import {
	useMockFetch,
	setupMockResponse,
	setupMockStatusResponse,
} from '../utils/test-utils.js';
import { test as testUrl, summarize } from '@/plugins/facebook.js';

// Enable mock fetch for all tests
useMockFetch();

const page = (title: string) => `<!DOCTYPE html>
<html>
<head>
	<meta property="og:title" content="${title}">
	<meta property="og:description" content="Post text">
	<meta property="og:site_name" content="facebed by pi.kt">
	<meta name="twitter:card" content="summary_large_image">
</head>
<body></body>
</html>`;

describe('Facebook Plugin', () => {
	test.each([
		'https://www.facebook.com/share/p/19bbiazEgn/',
		'https://www.facebook.com/share/1HtbnLAAsE/',
		'https://m.facebook.com/share/v/ABC123/',
		'https://facebook.com/reel/1234567890',
		'https://www.facebook.com/user/posts/pfbid02abc',
		'https://www.facebook.com/user/posts/some-title/123',
		'https://www.facebook.com/user/videos/123/',
		'https://www.facebook.com/groups/example/posts/123',
		'https://www.facebook.com/groups/example/permalink/123/',
		'https://www.facebook.com/watch/?v=123',
		'https://www.facebook.com/photo/?fbid=123&set=a.1',
		'https://www.facebook.com/photo.php?fbid=123',
		'https://www.facebook.com/permalink.php?story_fbid=123&id=456',
	])('should match %s', (url) => {
		expect(testUrl(new URL(url))).toBe(true);
	});

	test.each([
		'https://www.facebook.com/',
		'https://www.facebook.com/user',
		'https://www.facebook.com/watch/',
		'https://www.facebook.com/permalink.php?id=456',
		'https://www.facebook.com/login/?next=https%3A%2F%2Fwww.facebook.com%2Freel%2F1',
		'https://example.com/reel/1234567890',
	])('should not match %s', (url) => {
		expect(testUrl(new URL(url))).toBe(false);
	});

	test('should read the post from facebed without tracking parameters', async () => {
		setupMockResponse('https://facebed.com/permalink.php?story_fbid=123&id=456', page('Someone'));
		setupMockStatusResponse('https://facebed.com/favicon.ico', 404);

		const result = await summarize(new URL('https://www.facebook.com/permalink.php?id=456&fbclid=x&story_fbid=123'));

		expect(result).toMatchObject({
			title: 'Someone',
			description: 'Post text',
			sitename: 'Facebook',
			icon: 'https://www.facebook.com/favicon.ico',
			thumbnailStyle: 'summary_large_image',
		});
	});

	test('should return null for posts that are not public', async () => {
		setupMockResponse('https://facebed.com/share/p/missing/', page('Log in or sign up to view'));
		setupMockStatusResponse('https://facebed.com/favicon.ico', 404);

		expect(await summarize(new URL('https://www.facebook.com/share/p/missing/'))).toBeNull();
	});

	test('should return null when facebed fails', async () => {
		setupMockStatusResponse('https://facebed.com/reel/123', 500);

		expect(await summarize(new URL('https://www.facebook.com/reel/123'))).toBeNull();
	});
});
