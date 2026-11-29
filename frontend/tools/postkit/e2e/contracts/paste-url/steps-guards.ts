import { expect, type Page } from "@playwright/test";
import { settleFrames, syncSelection } from "../../helpers/editor";
import { selectTextIn } from "../../helpers/text-select";
import type { ContractContext } from "../../helpers/contract-types";
import {
	expectFile,
	expectMenu,
	keys,
	menu,
	pasteAt,
	pasteOnNewLine,
	SECOND,
	YOUTUBE,
} from "./page";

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

export const xPostsOnly = async (context: ContractContext) => {
	const { page } = context;
	await pasteOnNewLine(context, "https://x.com/hloth");
	await expectMenu(page, ["Link", "Link card"]);
	await keys(page, "Escape");
	await pasteOnNewLine(
		context,
		"https://x.com/hloth/status/1862948393712345678",
	);
	await expectMenu(page, ["Link", "Embed", "Link card"]);
	await keys(page, "Escape");
};

type Watched = Window & { postkitRejections?: string[] };

const watchRejections = async (page: Page) => {
	const errors: string[] = [];
	page.on("pageerror", (error) => errors.push(error.message));
	await page.evaluate(() => {
		const log: string[] = [];
		(window as Watched).postkitRejections = log;
		window.addEventListener("unhandledrejection", (event) =>
			log.push(String(event.reason)),
		);
	});
	return async () => [
		...errors,
		...(await page.evaluate(() => (window as Watched).postkitRejections!)),
	];
};

export const closesQuietly = async (context: ContractContext) => {
	const { page } = context;
	const seen = await watchRejections(page);
	for (const key of ["Escape", "Enter", "Escape", "Enter", "Escape", "Enter"]) {
		await pasteOnNewLine(context, YOUTUBE);
		await expect(menu(page)).toBeVisible();
		await keys(page, key);
		await expect(menu(page)).toBeHidden();
	}
	await settleFrames(page);
	await page.waitForTimeout(500);
	expect(await seen(), "no page error or unhandled rejection").toEqual([]);
};
