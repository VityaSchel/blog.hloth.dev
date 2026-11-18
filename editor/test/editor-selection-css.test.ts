import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const sheet = readFileSync(
	join(import.meta.dir, "../src/styles/editor.css"),
	"utf8",
);

type Rule = { selectors: string[]; body: string; at: number };

const rules = (): Rule[] =>
	[...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
		selectors: match[1]
			.split(/,(?![^(]*\))/)
			.map((selector) => selector.trim())
			.filter(Boolean),
		body: match[2],
		at: match.index,
	}));

const selectionRules = () =>
	rules().filter(({ selectors }) =>
		selectors.some((selector) => selector.includes("::selection")),
	);

describe("the focused selection is the gold token, scoped to the editor", () => {
	test("text in the document and in the title selects with --postkit-selection", () => {
		const gold = selectionRules().find(({ body }) =>
			/background(?:-color)?:\s*var\(--postkit-selection\)/.test(body),
		);
		expect(gold?.selectors).toEqual([
			":is(.ProseMirror, .postkit-title) ::selection",
		]);
	});

	test("no ::selection rule reaches the page outside the editor", () => {
		for (const { selectors } of selectionRules())
			for (const selector of selectors)
				expect(selector.startsWith("::selection")).toBe(false);
	});

	test("block mode, hidden selections and the marquee still clear it, by coming later", () => {
		const all = selectionRules();
		const gold = all.find(({ selectors }) =>
			selectors.includes(":is(.ProseMirror, .postkit-title) ::selection"),
		)!;
		const clear = all.find(({ body }) => /transparent/.test(body))!;
		expect(clear.selectors).toEqual([
			".ProseMirror.postkit-block-selecting ::selection",
			".ProseMirror-hideselection ::selection",
			":root.postkit-marquee ::selection",
		]);
		expect(clear.at).toBeGreaterThan(gold.at);
	});
});
