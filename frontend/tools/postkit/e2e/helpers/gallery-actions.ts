import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import type {
	Action,
	HostCall,
} from "blog.hloth.dev-editor/src/gallery/registry.ts";
import { selectTextIn } from "./text-select";
import { press } from "../contracts/keys";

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
	const chooser = page.waitForEvent("filechooser");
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

export const runAction = async (page: Page, action: Action) => {
	if ("hover" in action) return page.locator(action.hover).first().hover();
	if ("click" in action)
		return page
			.locator(action.click)
			.first()
			.click(action.at ? { position: action.at } : {});
	if ("dblclick" in action)
		return page.locator(action.dblclick).first().dblclick();
	if ("focus" in action) return page.locator(action.focus).first().focus();
	if ("press" in action) return page.keyboard.press(action.press);
	if ("type" in action) return page.keyboard.type(action.type);
	if ("wait" in action) return page.locator(action.wait).first().waitFor();
	if ("scroll" in action)
		return page
			.locator(action.scroll)
			.first()
			.evaluate((element) =>
				element.scrollIntoView({ block: "center", behavior: "instant" }),
			);
	if ("gone" in action)
		return page.locator(action.gone).first().waitFor({ state: "hidden" });
	if ("tick" in action) return page.clock.runFor(action.tick);
	if ("select" in action) return selectTextIn(page, action.select);
	if ("command" in action) return press(page, action.command);
	if ("choose" in action) return choose(page, action.choose);
	return hostCall(page, action);
};

export const runActions = async (page: Page, actions: Action[]) => {
	for (const action of actions) await runAction(page, action);
};
