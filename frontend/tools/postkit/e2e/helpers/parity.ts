import type { BrowserContext, Page } from "@playwright/test";
import { gotoPage, unmirror, unscope } from "./page-source";
import { settleFrames } from "./editor";
import { hydrateIslands } from "./hydrate";
import { collect, type Shape, type Surface } from "./parity-collect";

export type { Shape } from "./parity-collect";

export const EDITOR_SURFACE: Surface = {
	root: ".postkit-content",
	items: ":scope > *",
};

export const PAGE_SURFACE: Surface = {
	root: ".article-content:not([data-postkit])",
	items: ":scope > *",
};

const LAYOUT_PROPERTIES = [
	"display background-color color font-weight text-align vertical-align",
	"border-top-width border-top-style border-top-color border-collapse",
	"border-left-width border-left-color",
	"padding-top padding-right padding-bottom padding-left",
].flatMap((line) => line.split(" "));

export const shapes = (
	page: Page,
	surface: Surface,
	properties = LAYOUT_PROPERTIES,
) => page.evaluate(collect, { ...surface, properties });

const EDITOR_ONLY: Record<string, Record<string, string>> = {
	details: { inert: "" },
};

const describe = (node: Shape | string) =>
	typeof node === "string" ? JSON.stringify(node.trim()) : node.tag;

const diffNode = (
	path: string,
	editor: Shape | string | undefined,
	rendered: Shape | string | undefined,
	tolerance: number,
	out: string[],
) => {
	if (editor === undefined || rendered === undefined) {
		out.push(
			`${path}: editor ${editor ? describe(editor) : "∅"} ≠ page ${rendered ? describe(rendered) : "∅"}`,
		);
		return;
	}
	if (typeof editor === "string" || typeof rendered === "string") {
		const same =
			typeof editor === typeof rendered &&
			String(editor).trim() === String(rendered).trim();
		if (!same) out.push(`${path}: ${describe(editor)} ≠ ${describe(rendered)}`);
		return;
	}
	const here = `${path} > ${editor.tag}`;
	if (editor.tag !== rendered.tag) {
		out.push(`${path}: <${editor.tag}> ≠ <${rendered.tag}>`);
		return;
	}
	const names = new Set([
		...Object.keys(editor.attributes),
		...Object.keys(rendered.attributes),
	]);
	const editorOnly = EDITOR_ONLY[editor.tag] ?? {};
	for (const [name, value] of Object.entries(editorOnly)) {
		names.delete(name);
		if (
			editor.attributes[name] !== value ||
			rendered.attributes[name] !== undefined
		)
			out.push(
				`${here} @${name}: ${editor.attributes[name]} in the editor, ${rendered.attributes[name]} on the page`,
			);
	}
	for (const name of names)
		if (
			unscope(editor.attributes[name]) !==
			unscope(unmirror(rendered.attributes[name]))
		)
			out.push(
				`${here} @${name}: ${editor.attributes[name]} ≠ ${rendered.attributes[name]}`,
			);
	for (const axis of [0, 1])
		if (Math.abs(editor.box[axis] - rendered.box[axis]) > tolerance)
			out.push(
				`${here} ${axis ? "height" : "width"}: ${editor.box[axis]} ≠ ${rendered.box[axis]}`,
			);
	for (const name of Object.keys(editor.style))
		if (editor.style[name] !== rendered.style[name])
			out.push(
				`${here} ${name}: ${editor.style[name]} ≠ ${rendered.style[name]}`,
			);
	const length = Math.max(editor.children.length, rendered.children.length);
	for (let index = 0; index < length; index += 1)
		diffNode(
			`${here}[${index}]`,
			editor.children[index],
			rendered.children[index],
			tolerance,
			out,
		);
};

export const diffShapes = (
	editor: (Shape | string)[],
	rendered: (Shape | string)[],
	tolerance = 1,
) => {
	const out: string[] = [];
	const length = Math.max(editor.length, rendered.length);
	for (let index = 0; index < length; index += 1)
		diffNode(`#${index}`, editor[index], rendered[index], tolerance, out);
	return out;
};

const ISLAND_MODULE = /\.svelte(\?|$)/;

export const openRendered = async (
	context: BrowserContext,
	slug: string,
	{ hydrate = true, colorScheme = "light" as "light" | "dark" } = {},
) => {
	const page = await context.newPage();
	if (!hydrate)
		await page.route(
			(url) => ISLAND_MODULE.test(url.pathname),
			(route) => route.abort(),
		);
	await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
	await gotoPage(page, slug);
	await page.evaluate(() => document.fonts.ready);
	if (hydrate) await hydrateIslands(page);
	await settleFrames(page);
	return page;
};
