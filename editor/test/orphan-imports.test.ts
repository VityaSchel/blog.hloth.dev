import { describe, expect, test } from "bun:test";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";

const HEAD = `---
title: "Orphans"
---

`;

const serializedAs = (before: string, after: string) =>
	serializeDoc(docFromBaseline(createBaseline(after)), createBaseline(before));

describe("imports no block uses any more", () => {
	test("an image removed from a callout takes its import with it", () => {
		const after = `${HEAD}<Callout icon="smarty">\n\tNote.\n</Callout>\n\nTail.\n`;
		const before = `${HEAD}import imgabc from "./abc.avif";\n\n<Callout icon="smarty">\n\tNote.\n\n\t<Image src={imgabc} />\n</Callout>\n\nTail.\n`;
		expect(serializedAs(before, after)).toBe(after);
	});

	test("a removed sibling image drops only its own import", () => {
		const kept = `import imgkeep from "./keep.avif";\nimport Widget from "../Widget.astro";`;
		const after = `${HEAD}${kept}\n\n<Image src={imgkeep} />\n\nTail.\n`;
		const before = `${HEAD}${kept}\nimport imggone from "./gone.avif";\n\n<Image src={imgkeep} />\n\n<Image src={imggone} />\n\nTail.\n`;
		expect(serializedAs(before, after)).toBe(after);
	});

	test("an import still mentioned elsewhere stays", () => {
		const head = `${HEAD}import imgabc from "./abc.avif";\n\nIntro.\n\n`;
		const after = `${head}See {imgabc.src}.\n`;
		const before = `${head}<Image src={imgabc} />\n\nSee {imgabc.src}.\n`;
		expect(serializedAs(before, after)).toBe(after);
	});
});
