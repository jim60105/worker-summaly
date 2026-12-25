/**
 * Instagram Plugin Tests
 */

import { describe, test, expect } from 'vitest';
import {
	useMockFetch,
	setupMockResponse,
	setupMockStatusResponse,
} from '../utils/test-utils.js';

// Enable mock fetch for all tests
useMockFetch();

describe('Instagram Plugin', () => {
	describe('URL matching', () => {
		test('should match standard post URL', async () => {
			const { test: testUrl } = await import('@/plugins/instagram.js');
			expect(testUrl(new URL('https://www.instagram.com/p/ABC123/'))).toBe(true);
		});

		test('should match reel URL', async () => {
			const { test: testUrl } = await import('@/plugins/instagram.js');
			expect(testUrl(new URL('https://www.instagram.com/reel/XYZ789/'))).toBe(true);
		});

		test('should match post URL with username', async () => {
			const { test: testUrl } = await import('@/plugins/instagram.js');
			expect(testUrl(new URL('https://www.instagram.com/user.name_123/p/ABC123/'))).toBe(true);
		});

		test('should match reel URL with username', async () => {
			const { test: testUrl } = await import('@/plugins/instagram.js');
			expect(testUrl(new URL('https://www.instagram.com/user.name/reel/XYZ789/'))).toBe(true);
		});

		test('should not match user profile URL', async () => {
			const { test: testUrl } = await import('@/plugins/instagram.js');
			expect(testUrl(new URL('https://www.instagram.com/username/'))).toBe(false);
		});
	});

	test.each([
		'https://www.instagram.com/reels/XYZ789/',
		'https://www.instagram.com/p/ABC123/2/',
		'https://www.instagram.com/stories/user.name/123456789/',
	])('should match %s', async (url) => {
		const { test: testUrl } = await import('@/plugins/instagram.js');
		expect(testUrl(new URL(url))).toBe(true);
	});

	describe('Summarize behavior', () => {
		const page = (title: string) => `<!DOCTYPE html>
<html>
<head>
	<meta property="og:title" content="${title}">
	<meta property="og:site_name" content="Not Instagram">
	<link rel="alternate" type="application/activity+json" href="https://oginstagram.com/p/ABC123">
</head>
<body></body>
</html>`;

		test('should read the post from the preview site', async () => {
			const { summarize } = await import('@/plugins/instagram.js');
			setupMockResponse('https://oginstagram.com/p/ABC123/', page('Someone (@someone)'));
			setupMockStatusResponse('https://oginstagram.com/favicon.ico', 404);

			const result = await summarize(new URL('https://www.instagram.com/p/ABC123/?igsh=tracking'));

			expect(result?.title).toBe('Someone (@someone)');
			expect(result?.sitename).toBe('Instagram');
			expect(result?.icon).toBe('https://www.instagram.com/favicon.ico');
			expect(result?.activityPub).toBeNull();
		});

		test.each([
			['is down', () => setupMockStatusResponse('https://oginstagram.com/p/ABC123/', 500)],
			['does not have the post', () => setupMockResponse('https://oginstagram.com/p/ABC123/', page('Post unavailable'))],
		])('should read Instagram itself when the preview site %s', async (_name, setup) => {
			const { summarize } = await import('@/plugins/instagram.js');
			setup();
			setupMockStatusResponse('https://oginstagram.com/favicon.ico', 404);
			setupMockResponse('https://www.instagram.com/p/ABC123/', page('From Instagram'));
			setupMockStatusResponse('https://www.instagram.com/favicon.ico', 404);

			const result = await summarize(new URL('https://www.instagram.com/p/ABC123/'));

			expect(result?.title).toBe('From Instagram');
			expect(result?.sitename).toBe('Instagram');
		});

		test('should return null when both fail', async () => {
			const { summarize } = await import('@/plugins/instagram.js');
			setupMockStatusResponse('https://oginstagram.com/p/ERROR123/', 500);
			setupMockStatusResponse('https://www.instagram.com/p/ERROR123/', 500);

			expect(await summarize(new URL('https://www.instagram.com/p/ERROR123/'))).toBeNull();
		});
	});
});
