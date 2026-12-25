import * as cheerio from 'cheerio';
import type Summary from '@/summary.js';
import type { GeneralScrapingOptions } from '@/general.js';
import { clip } from '@/utils/clip.js';

export const name = 'ptt';

export function test(url: URL): boolean {
	if (url.hostname !== 'www.ptt.cc' && url.hostname !== 'ptt.cc') return false;
	// Match /bbs/{board}/{article_id}.html
	return /^\/bbs\/[a-zA-Z0-9_-]+\/M\.\d+\.A\.[A-Za-z0-9]+\.html$/.test(url.pathname);
}

export async function summarize(url: URL, opts?: GeneralScrapingOptions): Promise<Summary | null> {
	try {
		// The certificate of ptt.cc only covers www.ptt.cc
		const response = await fetch(new URL(url.pathname, 'https://www.ptt.cc').href, {
			headers: {
				'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Firefox/137.0',
				'Accept': 'text/html',
				'Accept-Language': 'zh-TW,zh;q=0.8,en-US;q=0.5,en;q=0.3',
				'Cookie': 'over18=1',
			},
			signal: AbortSignal.timeout(opts?.responseTimeout || 3000),
		});

		if (!response.ok) {
			console.warn({
				event: 'plugin_api_error',
				plugin: 'ptt',
				url: url.href,
				status: response.status,
			});
			return null;
		}

		const html = await response.text();
		const $ = cheerio.load(html);

		return buildSummary($);
	} catch (error) {
		console.error({
			event: 'plugin_error',
			plugin: 'ptt',
			url: url.href,
			error: error instanceof Error ? error.message : String(error),
		});
		return null;
	}
}

const IMAGE_URL = /https?:\/\/[^\s<>"']+?\.(?:jpe?g|png|gif|webp)(?:\?[^\s<>"']*)?/gi;

function buildSummary($: cheerio.CheerioAPI): Summary {
	const ogTitle = $('meta[property="og:title"]').attr('content');
	const ogDescription = $('meta[property="og:description"]').attr('content');

	const article = getArticleText($);
	const text = (extractNewsContent(article) ?? article)
		.replace(IMAGE_URL, '')
		.replace(/[^\S\n]+$/gm, '')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
	const description = text || ogDescription;

	return {
		title: ogTitle || 'PTT 文章',
		icon: 'https://www.ptt.cc/favicon.ico',
		description: description ? clip(description, 300) : null,
		thumbnail: article.match(IMAGE_URL)?.[0] ?? null,
		thumbnailStyle: null,
		sitename: 'PTT',
		player: { url: null, width: null, height: null, allow: [] },
		activityPub: null,
		fediverseCreator: null,
	};
}

/**
 * Get the text of the article itself, without its header, the signature of the site and the comments
 */
function getArticleText($: cheerio.CheerioAPI): string {
	const content = $('#main-content').clone();
	const nodes = content.contents();
	const end = nodes.toArray().findIndex(node => $(node).is('span.f2') && $(node).text().startsWith('※ 發信站:'));
	if (end !== -1) nodes.slice(end).remove();
	content.find('.article-metaline, .article-metaline-right, .push, span.f2').remove();
	return content.text().trim().replace(/\n--$/, '');
}

/**
 * News articles start with a form (source, reporter, headline); only its fourth item is the news itself
 */
function extractNewsContent(text: string): string | null {
	return /4\.\s*完整新聞內文\s*[：:]([\s\S]+?)(?=\n\s*5\.\s*完整新聞連結|$)/.exec(text)?.[1].trim() || null;
}
