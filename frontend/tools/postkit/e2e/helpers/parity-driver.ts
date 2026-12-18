import {
	expect,
	type ElementHandle,
	type Locator,
	type Page,
} from "@playwright/test";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, rename } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { settleFrames, waitForRenders } from "./editor";
import { SENTINEL, type ParityStep } from "./parity-matrix";
import { decodeImages } from "./layout-settle";
import { armChooser } from "./file-chooser";

const run = promisify(execFile);

const mediaDirectory = path.join(tmpdir(), "postkit-parity-media");

const MEDIA = {
	clip: [
		"-f",
		"lavfi",
		"-i",
		"testsrc=s=320x180:d=1:r=10",
		"-c:v",
		"libvpx-vp9",
	],
	image: ["-f", "lavfi", "-i", "testsrc=s=640x400", "-frames:v", "1"],
	video: [
		"-f",
		"lavfi",
		"-i",
		"testsrc=s=320x240:d=1:r=10",
		"-c:v",
		"libx264",
		"-pix_fmt",
		"yuv420p",
	],
} as const;

const FILES = { clip: "clip.webm", image: "upload.png", video: "upload.mp4" };

export const parityMedia = async (kind: keyof typeof MEDIA) => {
	await mkdir(mediaDirectory, { recursive: true });
	const file = path.join(mediaDirectory, FILES[kind]);
	if (!existsSync(file)) {
		const staging = path.join(mediaDirectory, `${process.pid}-${FILES[kind]}`);
		await run("ffmpeg", ["-y", "-loglevel", "error", ...MEDIA[kind], staging]);
		await rename(staging, file);
	}
	return file;
};

export const instance = async (page: Page, name: string, index: number) => {
	const handle = await page.evaluateHandle(
		({ name, index, sentinel }) => {
			const view = window.__postkit!.view;
			let after = -1;
			const found: number[] = [];
			view.state.doc.descendants((node, pos) => {
				if (node.isTextblock && node.textContent.trim() === sentinel)
					after = pos;
				else if (after >= 0 && pos > after && node.attrs.name === name)
					found.push(pos);
				return true;
			});
			const pos = found[index];
			if (pos === undefined) throw new Error(`no ${name} #${index}`);
			return view.nodeDOM(pos) as HTMLElement;
		},
		{ name, index, sentinel: SENTINEL },
	);
	return handle.asElement();
};

export const openInspector = async (
	page: Page,
	target: ElementHandle | Locator,
	label: string,
) => {
	const inspector = page.getByRole("dialog", { name: `${label} settings` });
	await expect(async () => {
		await target.click({ position: { x: 12, y: 3 } });
		await expect(inspector).toBeVisible({ timeout: 2_000 });
	}).toPass({ timeout: 15_000 });
	return inspector;
};

const selectedIdentifier = (page: Page, name: string) =>
	page.evaluate((name) => {
		const { selection } = window.__postkit!.view.state;
		const { node } = selection as { node?: { attrs: { attributes?: [] } } };
		const attributes = (node?.attrs.attributes ?? []) as {
			name?: string;
			value?: string;
		}[];
		return attributes.find((entry) => entry.name === name)?.value ?? null;
	}, name);

const applyStep = async (page: Page, inspector: Locator, step: ParityStep) => {
	if (step.kind === "text") {
		const field = inspector.getByLabel(step.label, { exact: true });
		await field.fill(step.value);
		await field.press("Tab");
	} else if (step.kind === "switch") {
		const toggle = inspector.getByRole("switch", { name: step.label });
		if ((await toggle.getAttribute("aria-checked")) !== String(step.on))
			await toggle.click();
		await expect(toggle).toHaveAttribute("aria-checked", String(step.on));
	} else if (step.kind === "emoji") {
		await inspector
			.getByRole("button", { name: step.label, exact: true })
			.click();
		const grid = page.getByRole("dialog", { name: "Choose emoji" });
		await grid.getByRole("option", { name: step.code, exact: true }).click();
		await expect(grid).toBeHidden();
	} else {
		const group = inspector
			.getByRole("group", { name: step.label, exact: true })
			.and(inspector.locator("[data-asset-field]"));
		const labelled = (await group.getAttribute("aria-labelledby")) ?? "";
		const name = labelled.replace(/^postkit-field-|-label$/g, "");
		const before = await selectedIdentifier(page, name);
		const { picked: chooser } = await armChooser(page);
		await group
			.getByRole("button", { name: /^(Replace|Upload|Choose file…)$/ })
			.click();
		await (await chooser).setFiles(await parityMedia(step.file));
		await expect
			.poll(() => selectedIdentifier(page, name), { timeout: 60_000 })
			.not.toBe(before);
		await expect(group).toHaveAttribute("data-asset-state", "filled", {
			timeout: 60_000,
		});
	}
	await settleFrames(page);
};

export const applySteps = async (
	page: Page,
	inspector: Locator,
	steps: ParityStep[],
) => {
	for (const step of steps) await applyStep(page, inspector, step);
	await waitForRenders(page);
};

export const replaceInlineEmoji = async (
	page: Page,
	target: ElementHandle,
	code: string,
) => {
	await target.click();
	const dialog = page.getByRole("dialog", { name: "Replace emoji" });
	await expect(dialog).toBeVisible();
	await dialog.getByRole("option", { name: code, exact: true }).click();
	await expect(dialog).toBeHidden();
	await waitForRenders(page);
};

export const settleMedia = async (page: Page) => {
	const height = await page.evaluate(
		() => document.documentElement.scrollHeight,
	);
	for (let top = 0; top < height; top += 700) {
		await page.evaluate((y) => window.scrollTo(0, y), top);
		await settleFrames(page);
	}
	await decodeImages(page);
	await page.evaluate(() => window.scrollTo(0, 0));
	await settleFrames(page);
};
