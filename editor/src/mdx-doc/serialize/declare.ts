import type { Node as PmNode } from "prosemirror-model";
import {
	declaredIn,
	referencedBy,
	type Declarations,
	type Names,
} from "../declarations";
import { placeImports } from "./import-order";

export const learn = (defined: Names, text: string) => {
	const found = declaredIn(text);
	for (const key of found.imports) defined.imports.add(key);
	for (const key of found.definitions) defined.definitions.add(key);
};

export const missingDeclarations = (
	block: PmNode,
	defined: Names,
	known: Declarations,
) => {
	const needed = referencedBy(block);
	const collect = (kind: keyof Declarations) => {
		const lines: string[] = [];
		for (const identifier of needed[kind]) {
			const line = known[kind].get(identifier);
			if (line === undefined || defined[kind].has(identifier)) continue;
			lines.push(line);
			defined[kind].add(identifier);
		}
		return lines;
	};
	const imports = collect("imports");
	const definitions = collect("definitions");
	return { imports, definitions, order: [...needed.imports] };
};

const IMPORT_TAIL = /(?:^|\n)import\s[^\n]*\n\n$/;

export const declarationText = (
	preamble: string,
	missing: ReturnType<typeof missingDeclarations>,
) => {
	const placed = missing.imports.length
		? placeImports(preamble, missing.imports, missing.order)
		: null;
	const head = placed?.preamble ?? preamble;
	const imports = placed?.imports ?? missing.imports;
	const groups = [imports, missing.definitions].filter((lines) => lines.length);
	if (!groups.length) return { preamble, text: "" };
	const grouped = !placed && imports.length > 0 && IMPORT_TAIL.test(head);
	return {
		preamble: grouped ? head.slice(0, -1) : head,
		text: `${groups.map((lines) => lines.join("\n")).join("\n\n")}\n\n`,
	};
};
