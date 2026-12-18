import type { Node as PmNode } from "prosemirror-model";
import { referencedBy } from "../declarations";

const IMPORT_LINE = /^import\s+(\w+)\s+from\s+[^\n]+\n(?:[ \t]*\n)*/gm;

const importsUsedBy = (blocks: PmNode[]) => {
	const names = new Set<string>();
	for (const block of blocks)
		for (const name of referencedBy(block).imports) names.add(name);
	return names;
};

export const orphanedImports = (current: PmNode[], previous: PmNode[]) => {
	const used = importsUsedBy(current);
	return new Set(
		[...importsUsedBy(previous)].filter((name) => !used.has(name)),
	);
};

export const withoutImports = (preamble: string, orphans: Set<string>) => {
	if (!orphans.size) return preamble;
	const kept = preamble.replace(IMPORT_LINE, (line, name: string) =>
		orphans.has(name) ? "" : line,
	);
	if (!kept || kept.endsWith("\n\n") || !preamble.endsWith("\n\n")) return kept;
	return kept.replace(/\n*$/, "\n\n");
};

export const stillMentioned = (source: string, orphans: Set<string>) =>
	new Set(
		[...orphans].filter((name) =>
			new RegExp(`(?<![\\w$])${name}(?![\\w$])`).test(source),
		),
	);
