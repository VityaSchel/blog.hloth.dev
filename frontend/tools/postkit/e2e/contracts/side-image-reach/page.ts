import { readFile } from "node:fs/promises";
import path from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import {
	releaseEditor,
	settleFrames,
	waitForRenders,
	waitForSaved,
} from "../../helpers/editor";
import { useFixture } from "../../helpers/fixture";
import { CONTRACTS_EXPECTED } from "../../helpers/contract-approval";
import { press } from "../keys";
import type { ContractContext } from "../run";
import { revealSide } from "../image-side/page";

export const MENU = "[role=menu][aria-label='Block actions']";
export const PANEL = "[data-postkit-inspector]";
export const ADD = "Add caption";
export const BESIDE = "The blockquote element represents";

const IMPORT = 'import imga47d9fb73 from "./a47d9fb733594a52.avif";\n\n';
const IMAGE = '<Image src={imga47d9fb73} alt="" />';
const HEADING = "## Blockquotes\n\n";

export type Side = "left" | "right";

export const besideText = (before: string, side: Side) => {
	const own = `\n${IMPORT}${IMAGE}\n`;
	if (!before.includes(own) || !before.includes(`${HEADING}${BESIDE}`))
		throw new Error("the real post lost its image or its blockquote text");
	const image = IMAGE.replace(" />", ` side="${side}" />`);
	return before
		.replace(own, "")
		.replace(`${HEADING}${BESIDE}`, `${HEADING}${IMPORT}${image}\n\n${BESIDE}`);
};

export const openSource = async ({ page }: ContractContext, source: string) => {
	const fixture = useFixture("markdown");
	await releaseEditor(page);
	await fixture.write(source);
	await page.unroute("**/_editor/save");
	await fixture.open(page);
	await waitForRenders(page);
	await expect.poll(fixture.readDisk).toBe(source);
	return source;
};

export const openBeside = (context: ContractContext, side: Side) =>
	openSource(context, besideText(context.before, side));

export const sideFigure = (page: Page) =>
	page.locator('.postkit-content > [data-component="Image"][data-side]');

export const decoded = async (page: Page, figure: Locator) => {
	await figure.evaluate(async (node) => {
		node.scrollIntoView({ block: "center" });
		for (const image of Array.from(node.querySelectorAll("img"))) {
			image.loading = "eager";
			await image.decode().catch(() => undefined);
		}
	});
	await waitForRenders(page);
	await settleFrames(page);
	await figure.evaluate((node) => node.scrollIntoView({ block: "center" }));
	await settleFrames(page);
	return figure;
};

export const reveal = async (page: Page) =>
	decoded(page, await revealSide(page));

export const paragraphBeside = (page: Page) =>
	page.locator(".postkit-content > p", { hasText: BESIDE }).first();

export const menu = (page: Page) => page.locator(MENU);

export const panel = (page: Page) => page.locator(PANEL);

export const expectedFile = (name: string) =>
	readFile(
		path.join(CONTRACTS_EXPECTED, `side-image-reach.${name}.mdx`),
		"utf8",
	);

export const expectSource = async (
	page: Page,
	readDisk: () => Promise<string>,
	source: string,
	message: string,
) => {
	await waitForSaved(page);
	await expect.poll(readDisk, { message }).toBe(source);
};

export const expectDisk = async (
	page: Page,
	readDisk: () => Promise<string>,
	name: string,
) =>
	expectSource(
		page,
		readDisk,
		await expectedFile(name),
		`disk equals side-image-reach.${name}`,
	);

export const undoTo = async (
	{ page, readDisk }: ContractContext,
	source: string,
) => {
	await page.evaluate(() => window.__postkit!.view.focus());
	await press(page, "history.undo");
	await expectSource(page, readDisk, source, "one ⌘Z gives the bytes back");
};

export const caretInCaption = (page: Page) =>
	expect
		.poll(
			() =>
				page.evaluate(() => {
					const { selection } = window.__postkit!.view.state;
					const { $from } = selection;
					return {
						empty: selection.empty,
						line: $from.parent.type.name,
						text: $from.parent.textContent,
						owner: $from.depth > 1 ? $from.node(-1).type.name : null,
						depth: $from.depth,
					};
				}),
			{ message: "the caret sits on the image's caption line" },
		)
		.toEqual({
			empty: true,
			line: "paragraph",
			text: "",
			owner: "image",
			depth: 2,
		});

export const watchSurfaces = (page: Page) =>
	page.evaluate(() => {
		const seen = { prevented: [] as boolean[], settings: false };
		(window as unknown as { __reach: typeof seen }).__reach = seen;
		window.addEventListener("contextmenu", (event) => {
			setTimeout(() => seen.prevented.push(event.defaultPrevented));
		});
		const settings = "[data-postkit-inspector], [data-postkit-peek]";
		new MutationObserver(() => {
			if (document.querySelector(settings)) seen.settings = true;
		}).observe(document.body, { childList: true, subtree: true });
	});

export const surfacesSeen = (page: Page) =>
	page.evaluate(
		() =>
			(
				window as unknown as {
					__reach: { prevented: boolean[]; settings: boolean };
				}
			).__reach,
	);

export const firstLine = (page: Page) =>
	paragraphBeside(page).evaluate((node) => {
		const range = document.createRange();
		range.selectNodeContents(node);
		const line = range.getClientRects()[0]!;
		return { x: line.left + 12, y: line.top + line.height / 2 };
	});

export const caretInText = async (page: Page) => {
	await paragraphBeside(page).evaluate((node) =>
		node.scrollIntoView({ block: "center" }),
	);
	await settleFrames(page);
	const point = await firstLine(page);
	await page.mouse.click(point.x, point.y);
	await settleFrames(page);
	await expect
		.poll(() =>
			page.evaluate(
				() => window.__postkit!.view.state.selection.$from.parent.type.name,
			),
		)
		.toBe("paragraph");
};

export const middle = async (target: Locator) => {
	const box = (await target.boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
