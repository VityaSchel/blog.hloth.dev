import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import type {
	Action,
	Drag,
	HostCall,
} from "blog.hloth.dev-editor/src/gallery/registry.ts";
import { selectTextIn } from "./text-select";
import { pasteText, press } from "../contracts/keys";
import { settleFrames } from "./editor";
import { holdMouse, releaseMouse, tickClock } from "./gallery-page";
import { armChooser } from "./file-chooser";

const TEXT = ":is(p, li, h1, h2, h3, h4, h5, h6, pre)";
const inEditorText = (element: Element, text: string) =>
	Boolean(window.__postkit) &&
	element.matches(`.ProseMirror ${text}, .ProseMirror ${text} *`) &&
	!element.closest("[data-postkit-view], [contenteditable=false]");

const selectionSettled = () => {
	const view = window.__postkit!.view;
	const selection = window.getSelection();
	if (!view.hasFocus() || !selection?.focusNode) return true;
	return (
		view.posAtDOM(selection.focusNode, selection.focusOffset) ===
		view.state.selection.head
	);
};

const syncClick = async (page: Page) => {
	await settleFrames(page);
	await page.waitForFunction(selectionSettled);
};

const FIXTURES = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"../fixtures",
);

const hostCall = (page: Page, call: HostCall) =>
	page.evaluate((request) => {
		const gallery = window.__gallery!;
		if ("save" in request) {
			const save = gallery.save as unknown as Record<
				string,
				(value?: number) => void
			>;
			return save[request.save]("count" in request ? request.count : undefined);
		}
		if ("watch" in request) return gallery.watch.diverge();
		const job = gallery.media.jobs().at(-1) ?? "";
		if (request.media === "step")
			return gallery.media.step(job, request.status);
		if (request.media === "sent")
			return gallery.media.sent(job, request.loaded, request.total);
		if (request.media === "fail" || request.media === "finish")
			return gallery.media[request.media](job, request.response);
		if (request.media === "silence")
			return gallery.media.silence(request.ms ?? 0);
		return gallery.media.cancelAck(job);
	}, call);

const choose = async (
	page: Page,
	target: { click: string; files: { name: string; from: string }[] },
) => {
	const { picked: chooser } = await armChooser(page);
	await page.locator(target.click).first().click();
	await (
		await chooser
	).setFiles(
		target.files.map(({ name, from }) => ({
			name,
			mimeType: name.endsWith(".heic") ? "image/heic" : "image/avif",
			buffer: readFileSync(path.join(FIXTURES, from)),
		})),
	);
};

const pointIn = async (
	page: Page,
	selector: string,
	at?: { x: number; y: number },
) => {
	const target = page.locator(selector).first();
	await target.scrollIntoViewIfNeeded();
	const box = (await target.boundingBox())!;
	return at
		? { x: box.x + at.x, y: box.y + at.y }
		: { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

const drag = async (page: Page, { from, at, to, toAt, hold }: Drag) => {
	const start = await pointIn(page, from, at);
	await page.mouse.move(start.x, start.y);
	await page.mouse.down();
	await page.mouse.move(start.x + 6, start.y + 4, { steps: 3 });
	const end = await pointIn(page, to, toAt);
	await page.mouse.move(end.x, end.y, { steps: 10 });
	await page.mouse.move(end.x, end.y + 0.5);
	await settleFrames(page);
	if (hold) return void holdMouse(page);
	await page.mouse.up();
	await settleFrames(page);
};

export const runAction = async (page: Page, action: Action) => {
	if ("hover" in action) return page.locator(action.hover).first().hover();
	if ("click" in action) {
		const target = page.locator(action.click).first();
		await target.waitFor();
		const text = await target.evaluate(inEditorText, TEXT);
		await target.click(action.at ? { position: action.at } : {});
		if (text) await syncClick(page);
		return;
	}
	if ("dblclick" in action)
		return page.locator(action.dblclick).first().dblclick();
	if ("contextmenu" in action)
		return page
			.locator(action.contextmenu)
			.first()
			.click({
				button: "right",
				...(action.at ? { position: action.at } : {}),
			});
	if ("focus" in action) return page.locator(action.focus).first().focus();
	if ("press" in action) return page.keyboard.press(action.press);
	if ("type" in action) return page.keyboard.type(action.type);
	if ("paste" in action) return pasteText(page, action.paste);
	if ("wait" in action) return page.locator(action.wait).first().waitFor();
	if ("scroll" in action)
		return page
			.locator(action.scroll)
			.first()
			.evaluate((element) =>
				element.scrollIntoView({ block: "center", behavior: "instant" }),
			);
	if ("decoded" in action)
		return page
			.locator(action.decoded)
			.evaluateAll((images) =>
				Promise.all(
					images.map((image) =>
						(image as HTMLImageElement).decode().catch(() => undefined),
					),
				),
			);
	if ("gone" in action)
		return page.locator(action.gone).first().waitFor({ state: "hidden" });
	if ("tick" in action) return tickClock(page, action.tick);
	if ("select" in action) return selectTextIn(page, action.select);
	if ("command" in action) return press(page, action.command);
	if ("choose" in action) return choose(page, action.choose);
	if ("drag" in action) return drag(page, action.drag);
	return hostCall(page, action);
};

export const runActions = async (page: Page, actions: Action[]) => {
	await releaseMouse(page);
	for (const action of actions) await runAction(page, action);
};
