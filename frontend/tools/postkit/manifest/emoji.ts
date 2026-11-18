import { readFileSync } from "node:fs";
import path from "node:path";

type EmojiEntry = { code: string; file: string };

const IMPORT = /^\s*import\s+(\w+)\s+from\s+"\$emoji\/([^"]+)";/gm;
const MAP_BODY = /const emojiMap[^{]*{([^}]*)}/s;
const MAP_ENTRY = /^\s*(?:"([^"]+)"|(\w+))\s*(?::\s*(\w+))?\s*,?\s*$/;

export const readEmojiManifest = (frontendRoot: string): EmojiEntry[] => {
	const source = readFileSync(
		path.join(frontendRoot, "src/components/Emoji.svelte"),
		"utf8",
	);
	const files = new Map<string, string>();
	for (const [, local, file] of source.matchAll(IMPORT)) files.set(local, file);

	const body = MAP_BODY.exec(source)?.[1];
	if (!body) throw new Error("postkit: emojiMap not found in Emoji.svelte");

	const entries: EmojiEntry[] = [];
	for (const line of body.split("\n")) {
		const match = MAP_ENTRY.exec(line);
		if (!match) continue;
		const code = match[1] ?? match[2];
		const local = match[3] ?? match[2];
		const file = local && files.get(local);
		if (code && file) entries.push({ code, file });
	}
	return entries.sort((a, b) => a.code.localeCompare(b.code));
};
