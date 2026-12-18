import { expect, type Locator, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { linkKey } from "../../../../../src/lib/embed/preview-keys";
import { settleFrames, snapshot } from "../../helpers/editor";
import { openInspector } from "../../helpers/parity-driver";
import {
	forgetPreviews,
	savedPreview,
	startPreviewStub,
	type PreviewStub,
	type StubOptions,
} from "../../helpers/preview-stub";
import type { ContractContext } from "../../helpers/contract-types";
import { block, menu, pasteOnNewLine } from "../paste-url/page";

export const STATUS = "[data-postkit-preview-hint]";
export const CARD_URL = "https://stub.example.com/autoprev-card";

export const youtube = (id: string) => `https://www.youtube.com/watch?v=${id}`;

export const youtubeFiles = (id: string) => [
	`youtube-${id}.json`,
	`youtube-${id}.jpg`,
];

export const linkFiles = (url: string) => [
	`${linkKey(url)}.json`,
	`${linkKey(url)}.jpg`,
];

export const statusOf = (target: Locator) => target.locator(STATUS);

export const newestEmbed = (page: Page) => block(page, "Embed").first();

export const pasteAs = async (
	context: ContractContext,
	url: string,
	row: "Embed" | "Rich link",
) => {
	await pasteOnNewLine(context, url);
	await menu(context.page).getByRole("option", { name: row }).click();
	await expect(menu(context.page)).toBeHidden();
};

export const withStub = async (
	page: Page,
	options: StubOptions,
	run: (stub: PreviewStub) => Promise<void>,
) => {
	const stub = await startPreviewStub(page, options);
	try {
		await run(stub);
	} finally {
		await stub.close();
	}
};

export const fresh = (...files: string[][]) => forgetPreviews(...files.flat());

export const saved = (file: string) => existsSync(savedPreview(file));

export const count = (stub: PreviewStub, path: string) =>
	stub.requests.filter((request) => request === path).length;

export const expectFetched = async (target: Locator, title: string) => {
	await expect(target).toContainText(title, { timeout: 20_000 });
	await expect(statusOf(target)).toHaveCount(0);
};

export const quiet = async (page: Page) => {
	await expect
		.poll(async () => (await snapshot(page)).pendingPreviews, {
			timeout: 20_000,
		})
		.toBe(0);
	await settleFrames(page);
};

export const inspectorField = async (
	page: Page,
	target: Locator,
	component: string,
	label: string,
) => {
	const inspector = await openInspector(page, target, component);
	return inspector.getByLabel(label, { exact: true });
};
