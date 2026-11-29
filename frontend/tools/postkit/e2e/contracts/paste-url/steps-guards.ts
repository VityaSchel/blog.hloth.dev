import { expect } from "@playwright/test";
import { syncSelection } from "../../helpers/editor";
import { selectTextIn } from "../../helpers/text-select";
import type { ContractContext } from "../../helpers/contract-types";
import { expectFile, menu, pasteAt, SECOND, YOUTUBE } from "./page";

export const insideLinkIsText = async (context: ContractContext) => {
	const { page } = context;
	await selectTextIn(page, {
		in: ".postkit-content a[href='https://blog.hloth.dev']",
		text: "li",
		collapse: "end",
	});
	await syncSelection(page);
	await pasteAt(page, YOUTUBE);
	await expect(menu(page)).toBeHidden();
	await expectFile(context, "paste-url.inside-link.mdx", [SECOND]);
};
