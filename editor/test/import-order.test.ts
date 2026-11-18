import { describe, expect, test } from "bun:test";
import {
	createBaseline,
	docFromBaseline,
	serializeLineage,
} from "../src/mdx-doc/serialize";
import { placeImports } from "../src/mdx-doc/serialize/import-order";

const HEAD = `---
title: "Imports"
---

Intro.

`;

const line = (name: string) => `import img${name} from "./${name}.avif";`;
const item = (name: string) => `\t<Image src={img${name}} alt="" />`;
const carousel = (names: string[], imports: string[]) =>
	`${HEAD}${imports.map(line).join("\n")}\n\n<Carousel>\n${names.map(item).join("\n")}\n</Carousel>\n\nTail.\n`;

const saved = (before: string, after: string) => {
	const next = createBaseline(after);
	return serializeLineage(
		{
			doc: docFromBaseline(next),
			frontmatter: next.frontmatter?.raw ?? null,
			declarations: next.declarations,
		},
		createBaseline(before),
	).source;
};

describe("imports a block brings back", () => {
	test("an undone removal puts the import back where the item sits", () => {
		const restored = carousel(["a", "b", "c"], ["a", "b", "c"]);
		expect(
			saved(carousel(["c"], ["c"]), restored.replace(`${item("a")}\n`, "")),
		).toBe(carousel(["b", "c"], ["b", "c"]));
		expect(saved(carousel(["b", "c"], ["b", "c"]), restored)).toBe(restored);
	});

	test("an appended item keeps the author's own import order", () => {
		const before = carousel(["a", "z"], ["z", "a"]);
		const after = `${HEAD}${["z", "a", "m"].map(line).join("\n")}\n\n<Carousel>\n${["a", "z", "m"].map(item).join("\n")}\n</Carousel>\n\nTail.\n`;
		expect(saved(before, after)).toBe(after);
	});

	test("a preamble without imports is left to the caller", () => {
		expect(placeImports("\n\n", [line("a")], ["imga"])).toBeNull();
		expect(
			placeImports(`${line("b")}\n\n`, [line("a")], ["imga", "imgb"]),
		).toEqual({
			preamble: "",
			imports: [line("a"), line("b")],
		});
	});
});
