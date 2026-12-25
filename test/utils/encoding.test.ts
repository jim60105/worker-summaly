import { describe, expect, test } from 'vitest';
import { decodeHtml } from '@/utils/encoding.js';

const encoder = new TextEncoder();

/** Concatenate ASCII/UTF-8 strings and raw bytes */
function bytes(...parts: (string | number[])[]): Uint8Array {
	return Uint8Array.from(parts.flatMap(part => typeof part === 'string' ? [...encoder.encode(part)] : part));
}

const SJIS_NIHON = [0x93, 0xfa, 0x96, 0x7b];
const EUCJP_NIHON = [0xc6, 0xfc, 0xcb, 0xdc];

describe('decodeHtml', () => {
	test.each(['Shift_JIS', 'shift-jis', 'x-sjis', 'Windows-31J', 'cp932'])('content-type charset: %s', (label) => {
		expect(decodeHtml(bytes('<title>', SJIS_NIHON, '</title>'), `text/html; charset=${label}`).text).toBe('<title>日本</title>');
	});

	test.each([
		['<meta charset="Shift_JIS">'],
		['<meta charset=shift_jis>'],
		['<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=Shift_JIS">'],
		['<!-- <meta charset="utf-8"> --><meta charset="shift_jis">'],
		['<meta name="description" content="Set charset=euc-jp here"><meta charset="shift_jis">'],
		['<meta charset="no-such-charset"><meta charset="shift_jis">'],
	])('meta: %s', (meta) => {
		expect(decodeHtml(bytes(meta, SJIS_NIHON)).text).toBe(`${meta}日本`);
	});

	test('content-type charset wins over the meta', () => {
		expect(decodeHtml(bytes('<meta charset="shift_jis">', EUCJP_NIHON), 'text/html; charset=euc-jp').text).toContain('日本');
	});

	test('a wrong UTF-8 content-type falls back to the meta', () => {
		expect(decodeHtml(bytes('<meta charset="shift_jis">', SJIS_NIHON), 'text/html; charset=utf-8').text).toContain('日本');
	});

	test('a UTF-8 content-type wins over a wrong meta', () => {
		expect(decodeHtml(bytes('<meta charset="shift_jis">日本'), 'text/html; charset=utf-8').text).toContain('日本');
	});

	test('ISO-8859-1 content-type comes after the clues of the page', () => {
		const contentType = 'text/html; charset=ISO-8859-1';
		expect(decodeHtml(bytes('<meta charset="shift_jis">', SJIS_NIHON), contentType).text).toContain('日本');
		expect(decodeHtml(bytes('日本'), contentType).text).toBe('日本');
		expect(decodeHtml(bytes('Caf', [0xe9]), contentType).text).toBe('Café');
	});

	test('BOM wins and is not part of the text', () => {
		expect(decodeHtml(bytes([0xef, 0xbb, 0xbf], '日本'), 'text/html; charset=euc-jp').text).toBe('日本');
		expect(decodeHtml(bytes([0xff, 0xfe, 0xe5, 0x65, 0x2c, 0x67])).text).toBe('日本');
		expect(decodeHtml(bytes([0xfe, 0xff, 0x65, 0xe5, 0x67, 0x2c])).text).toBe('日本');
	});

	test('a meta claiming UTF-16 is read as UTF-8', () => {
		expect(decodeHtml(bytes('<meta charset="utf-16">日本')).text).toContain('日本');
	});

	test('no clue: UTF-8, replacing invalid bytes', () => {
		expect(decodeHtml(bytes('日本'))).toEqual({ text: '日本', encoding: 'utf-8' });
		expect(decodeHtml(bytes('a', [0xff])).text).toBe('a\ufffd');
		expect(decodeHtml(new Uint8Array()).text).toBe('');
	});
});
