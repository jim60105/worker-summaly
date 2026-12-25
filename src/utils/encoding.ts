// Bytes to scan for <meta charset>
const META_PRESCAN_BYTES = 8 * 1024;

const headerCharset = /charset\s*=\s*["']?([\w-]+)/i;
const metaTag = /<meta\b[^>]*>/gi;
const metaCharset = /\scharset\s*=\s*["']?\s*([\w-]+)/i;
const metaContentType = /\shttp-equiv\s*=\s*["']?\s*content-type\b/i;
const comment = /<!--[\s\S]*?(?:-->|$)/g;

// Labels that the Workers runtime may not know
const ENCODING_ALIASES: Record<string, string> = {
	'shift-jis': 'shift_jis',
	'windows-31j': 'shift_jis',
	'x-sjis': 'shift_jis',
	'cp932': 'shift_jis',
	'gb2312': 'gbk',
};

// Every byte maps to one character, so ASCII markup stays readable whatever the real encoding is
const latin1Decoder = new TextDecoder('latin1');
const utf8Decoder = new TextDecoder('utf-8');
const strictUtf8Decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false });

/**
 * Get the canonical name of an encoding label
 * @returns Encoding name, or null if unsupported
 */
function toEncoding(label: string): string | null {
	const lower = label.toLowerCase();
	try {
		return new TextDecoder(ENCODING_ALIASES[lower] || lower).encoding.toLowerCase();
	} catch {
		console.warn({
			event: 'encoding_unsupported',
			detectedCharset: label,
		});
		return null;
	}
}

function fromBom(body: Uint8Array): string | null {
	if (body[0] === 0xef && body[1] === 0xbb && body[2] === 0xbf) return 'utf-8';
	if (body[0] === 0xff && body[1] === 0xfe) return 'utf-16le';
	if (body[0] === 0xfe && body[1] === 0xff) return 'utf-16be';
	return null;
}

function fromContentType(contentType: string | null | undefined): string | null {
	const label = contentType?.match(headerCharset)?.[1];
	return label ? toEncoding(label) : null;
}

function fromMeta(body: Uint8Array): string | null {
	const head = latin1Decoder.decode(body.subarray(0, META_PRESCAN_BYTES)).replace(comment, '');

	for (const [tag] of head.matchAll(metaTag)) {
		// Quoted values are blanked so that `charset=` inside e.g. a description is not taken for the attribute
		const unquoted = tag.replace(/=\s*("[^"]*"|'[^']*')/g, (_, value: string) => (/\s|=/.test(value) ? '=""' : `=${value}`));
		const label =
			unquoted.match(metaCharset)?.[1] ||
			(metaContentType.test(tag) ? tag.match(headerCharset)?.[1] : null);
		const encoding = label ? toEncoding(label) : null;
		if (!encoding) continue;

		// A document whose meta is readable as ASCII cannot be UTF-16 (HTML spec)
		return encoding.startsWith('utf-16') ? 'utf-8' : encoding;
	}

	return null;
}

function decodeStrictUtf8(body: Uint8Array): string | null {
	try {
		return strictUtf8Decoder.decode(body);
	} catch {
		return null;
	}
}

/**
 * Decode an HTML body, using the first clue that fits:
 * BOM, content-type charset, `<meta charset>`, then UTF-8.
 *
 * Two declarations that servers often get wrong are not trusted blindly:
 * UTF-8 is used only if the body is valid UTF-8, and windows-1252 (ISO-8859-1)
 * in the content-type comes after the clues of the page itself.
 */
export function decodeHtml(body: Uint8Array, contentType?: string | null): { text: string; encoding: string } {
	const bom = fromBom(body);
	if (bom) {
		return { text: new TextDecoder(bom).decode(body), encoding: bom };
	}

	const header = fromContentType(contentType);
	const isLatin1Header = header === 'windows-1252' || header === 'iso-8859-1';

	if (header && header !== 'utf-8' && !isLatin1Header) {
		return { text: new TextDecoder(header).decode(body), encoding: header };
	}

	const meta = fromMeta(body);

	// A UTF-8 header wins over the meta, as long as the body agrees
	if (header === 'utf-8' || !meta || meta === 'utf-8') {
		const text = decodeStrictUtf8(body);
		if (text !== null) return { text, encoding: 'utf-8' };
	}

	const fallback = (meta !== 'utf-8' && meta) || (isLatin1Header && header);
	if (fallback) {
		return { text: new TextDecoder(fallback).decode(body), encoding: fallback };
	}

	return { text: utf8Decoder.decode(body), encoding: 'utf-8' };
}
