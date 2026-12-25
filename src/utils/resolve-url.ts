/**
 * Resolve a possibly relative URL
 * @returns Absolute URL, or null if it cannot be resolved against the base
 */
export function resolveUrl(href: string, base: string): string | null {
	try {
		return new URL(href, base).href;
	} catch {
		return null;
	}
}
