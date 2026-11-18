import type { Page } from "@playwright/test";
import { caretAtParagraphEnd } from "./real-post";
import { slashPick } from "./palette-scroll";

export const FOOTNOTE_ANCHOR = "hariosam ex eat.";

export const DEFINITION =
	"The above quote is excerpted from Rob Pike's [talk](https://www.youtube.com/watch?v=PAAkCSZUG1c) during Gopherfest, November 18, 2015.";

export const reference = (page: Page, label: string) =>
	page
		.locator(`.postkit-content sup[data-postkit-footnote="${label}"] a`)
		.first();

export const definition = (page: Page, label: string) =>
	page.locator(
		`.postkit-content section.footnotes li[data-footnote="${label}"]`,
	);

export const caretNode = (page: Page) =>
	page.evaluate(() => {
		const { $from } = window.__postkit!.view.state.selection;
		const parent = $from.depth > 0 ? $from.node($from.depth - 1) : null;
		return {
			type: parent?.type.name ?? null,
			identifier: parent?.attrs.identifier ?? null,
			paragraphs: parent?.childCount ?? 0,
		};
	});

export const insertFootnoteAfter = async (page: Page, text: string) => {
	await caretAtParagraphEnd(page, text);
	await slashPick(page, "Footnote");
};

type SectionShape = {
	last: boolean;
	heading: string;
	items: { id: string; height: number; left: number; width: number }[];
	references: { text: string; href: string }[];
};

export const sectionShape = (page: Page, root: string) =>
	page.evaluate((selector): SectionShape => {
		const scope = document.querySelector(selector)!;
		const section = scope.querySelector("section.footnotes")!;
		const heading = section.querySelector("h2#footnote-label.sr-only");
		const bounds = section.getBoundingClientRect();
		return {
			last:
				Array.from(scope.querySelectorAll("*")).at(-1)!.closest("section") ===
				section,
			heading: heading?.firstChild?.textContent ?? "",
			items: Array.from(section.querySelectorAll(":scope > ol > li")).map(
				(li) => {
					const box = li.getBoundingClientRect();
					return {
						id: li.id,
						height: Math.round(box.height),
						left: Math.round(box.left - bounds.left),
						width: Math.round(box.width),
					};
				},
			),
			references: Array.from(
				scope.querySelectorAll("sup > a[data-footnote-ref]"),
			)
				.filter((link) => !link.closest("pre"))
				.map((link) => ({
					text: link.textContent ?? "",
					href: link.getAttribute("href") ?? "",
				})),
		};
	}, root);

type Signature = {
	tag: string;
	attributes: string[];
	children: (Signature | string)[];
};

export const sectionSignature = (page: Page, root: string) =>
	page.evaluate((selector): Signature | null => {
		const SKIP =
			'.ProseMirror-trailingBreak, .ProseMirror-separator, a[aria-label="Link to heading"]';
		const KEPT = ["id", "class", "href", "aria-label", "data-footnote-backref"];
		const OWN_CLASS = /^(postkit-|ProseMirror)/;
		const typographic = (text: string) =>
			text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
		const attributesOf = (element: Element) =>
			KEPT.flatMap((name) => {
				const value = element.getAttribute(name);
				if (value === null) return [];
				if (name !== "class") return [`${name}=${value}`];
				const kept = value.split(/\s+/).filter((c) => c && !OWN_CLASS.test(c));
				return kept.length ? [`class=${kept.sort().join(" ")}`] : [];
			});
		const merged = (nodes: (Signature | string)[]) =>
			nodes
				.reduce<(Signature | string)[]>((out, node) => {
					const last = out.at(-1);
					if (typeof node === "string" && typeof last === "string")
						out[out.length - 1] = last + node;
					else out.push(node);
					return out;
				}, [])
				.map((node) =>
					typeof node === "string"
						? typographic(node.replace(/\s+/g, " "))
						: node,
				)
				.filter((node) => typeof node !== "string" || node.trim());
		const walk = (node: Node): (Signature | string)[] => {
			if (node.nodeType === Node.TEXT_NODE) return [node.textContent ?? ""];
			if (!(node instanceof Element) || node.matches(SKIP)) return [];
			if (node.matches(".postkit-glyph, [data-postkit-glyph]"))
				return [node.textContent ?? ""];
			const children = Array.from(node.childNodes).flatMap(walk);
			if (node.matches("[data-postkit-tight], .ProseMirror-widget"))
				return children;
			const tag = node.tagName.toLowerCase();
			return [
				{ tag, attributes: attributesOf(node), children: merged(children) },
			];
		};
		const section = document.querySelector(`${selector} section.footnotes`);
		return section ? (walk(section)[0] as Signature) : null;
	}, root);
