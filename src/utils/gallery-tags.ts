const NAMESPACE_NAMES = new Map([
	['artist', '繪師'],
	['character', '角色'],
	['cosplayer', 'coser'],
	['female', '女性'],
	['group', '社團'],
	['language', '語言'],
	['male', '男性'],
	['mixed', '混合'],
	['other', '其他'],
	['parody', '原作'],
	['reclass', '重新分類'],
	['tag', '標籤'],
	['temp', '臨時'],
]);

/**
 * List gallery tags as one line per namespace, in their original order
 */
export function formatGalleryTags(tags: Array<{ namespace: string; name: string }>): string[] {
	const groups = new Map<string, string[]>();
	for (const { namespace, name } of tags) {
		groups.set(namespace, [...(groups.get(namespace) ?? []), name]);
	}
	return [...groups].map(([namespace, names]) => `${NAMESPACE_NAMES.get(namespace) ?? namespace}: ${names.join(', ')}`);
}
