/**
 * Threads Plugin Tests
 */

import { describe, test, expect } from 'vitest';
import {
	mockResponses,
	useMockFetch,
	setupMockResponse,
	setupMockStatusResponse,
} from '../utils/test-utils.js';
import { test as testUrl, summarize } from '@/plugins/threads.js';

// Enable mock fetch for all tests
useMockFetch();

const POST = '@natgeo/post/DbTBdl3kz2g';

const page = (title: string) => `<!DOCTYPE html>
<html>
<head>
	<meta property="og:site_name" content="Someone else">
	<meta property="og:title" content="${title}">
	<meta property="og:description" content="Post text">
	<meta property="og:image" content="https://scontent.cdninstagram.com/image.jpg">
</head>
<body></body>
</html>`;

/** Answer a request as if it had been redirected */
function setupMockRedirect(from: string, to: string, body: string) {
	setupMockResponse(from, body);
	const response = mockResponses.get(from) as Response;
	const clone = response.clone.bind(response);
	response.clone = () => Object.defineProperty(clone(), 'url', { value: to });
}

describe('Threads Plugin', () => {
	test.each([
		'https://www.threads.com/@username/post/ABC123xyz',
		'https://threads.com/@user.name_1/post/D-F_456/',
		'https://www.threads.com/@username/post/ABC123xyz/some-title',
		'https://www.threads.net/@username/post/ABC123xyz',
		'https://threads.net/t/ABC123xyz/',
		'https://www.threads.com/share/ABC123xyz',
	])('should match %s', (url) => {
		expect(testUrl(new URL(url))).toBe(true);
	});

	test.each([
		'https://www.threads.com/@username',
		'https://www.threads.com/',
		'https://www.threads.com/?error=invalid_post',
		'https://example.com/@user/post/ABC123',
	])('should not match %s', (url) => {
		expect(testUrl(new URL(url))).toBe(false);
	});

	test('should read the official page', async () => {
		setupMockResponse(`https://www.threads.com/${POST}`, page('National Geographic (@natgeo) on Threads'));
		setupMockStatusResponse('https://www.threads.com/favicon.ico', 200);

		const result = await summarize(new URL(`https://threads.net/${POST}?xmt=tracking`));

		expect(result?.title).toBe('National Geographic (@natgeo) on Threads');
		expect(result?.description).toBe('Post text');
		expect(result?.thumbnail).toBe('https://scontent.cdninstagram.com/image.jpg');
		expect(result?.sitename).toBe('Threads');
	});

	test('should use the preview site when the official page fails', async () => {
		setupMockStatusResponse(`https://www.threads.com/${POST}`, 429);
		setupMockResponse(`https://fixthreads.seria.moe/${POST}`, page('@natgeo on Threads'));
		setupMockStatusResponse('https://fixthreads.seria.moe/favicon.ico', 404);

		const result = await summarize(new URL(`https://www.threads.com/${POST}`));

		expect(result?.title).toBe('@natgeo on Threads');
		expect(result?.sitename).toBe('Threads');
	});

	test('should use the preview site when Threads asks to log in', async () => {
		setupMockRedirect(`https://www.threads.com/${POST}`, 'https://www.threads.com/login', page('Threads • Log in'));
		setupMockResponse(`https://fixthreads.seria.moe/${POST}`, page('@natgeo on Threads'));
		setupMockStatusResponse('https://fixthreads.seria.moe/favicon.ico', 404);

		const result = await summarize(new URL(`https://www.threads.com/${POST}`));

		expect(result?.title).toBe('@natgeo on Threads');
	});

	test('should return null when both redirect to the login page', async () => {
		const login = 'https://www.threads.com/?error=invalid_post';
		setupMockRedirect(`https://www.threads.com/${POST}`, login, page('Threads • Log in'));
		setupMockRedirect(`https://fixthreads.seria.moe/${POST}`, login, page('Threads • Log in'));

		expect(await summarize(new URL(`https://www.threads.com/${POST}`))).toBeNull();
	});
});
