import { expect, type Page } from "@playwright/test";
import { settleFrames, waitForSaved } from "../../helpers/editor";
import type { ContractContext } from "../../helpers/contract-types";
import { press } from "../keys";
import { SECOND, menu, row } from "./page";

const STYLES: [string, string][] = [
	["style.heading1", "heading:1"],
	["style.heading2", "heading:2"],
	["style.heading3", "heading:3"],
	["style.heading4", "heading:4"],
	["style.heading5", "heading:5"],
	["style.heading6", "heading:6"],
	["style.bulletList", "list:false"],
	["style.orderedList", "list:true"],
	["style.quote", "blockquote"],
	["style.codeBlock", "codeBlock"],
	["style.paragraph", "paragraph"],
];

const styleAt = (context: ContractContext) =>
	context.page.evaluate((needle) => {
		const { doc } = window.__postkit!.view.state;
		let found = "";
		doc.descendants((node, _pos, parent) => {
			if (found || !node.isTextblock) return !found;
			if (!node.textContent.startsWith(needle)) return true;
			const wrapper = parent && parent.type.name !== "doc" ? parent : null;
			const outer = wrapper?.type.name === "listItem" ? "list" : null;
			if (node.type.name === "heading") found = `heading:${node.attrs.depth}`;
			else if (outer) found = "list";
			else if (wrapper) found = wrapper.type.name;
			else found = node.type.name;
			return false;
		});
		return found;
	}, SECOND);

const listKind = (context: ContractContext) =>
	context.page.evaluate((needle) => {
		const { doc } = window.__postkit!.view.state;
		let ordered: boolean | null = null;
		doc.descendants((node) => {
			if (ordered !== null) return false;
			if (node.type.name === "list" && node.textContent.startsWith(needle))
				ordered = Boolean(node.attrs.ordered);
			return ordered === null;
		});
		return ordered;
	}, SECOND);

export const styleChords = async (context: ContractContext) => {
	const { page } = context;
	for (const [id, style] of STYLES) {
		await context.caretAt(SECOND);
		await press(page, id);
		await settleFrames(page);
		const [kind, ordered] = style.split(":");
		if (kind === "list") {
			expect(await styleAt(context), id).toBe("list");
			expect(String(await listKind(context)), id).toBe(ordered);
		} else expect(await styleAt(context), id).toBe(style);
		if (id !== "style.paragraph") {
			await press(page, "history.undo");
			await expect.poll(() => styleAt(context)).toBe("paragraph");
		}
	}
	await waitForSaved(page);
};

export const turnIntoHeading = async (page: Page) => {
	await row(menu(page), /^Turn into/).hover();
	const list = page.getByRole("menu", { name: "Turn into" });
	await expect(list).toBeVisible();
	await list.getByRole("menuitemradio", { name: /Heading 2/ }).click();
	await expect(menu(page)).toBeHidden();
};
