import { expect, type Locator, type Page } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { galleryDirectory } from "./paths";
import { freshShot, galleryFile } from "./gallery";
import { componentNamed } from "./components";
import { settleFrames } from "./editor";
import { posOf } from "./drag";
import { eachTheme } from "./visual-shots";

export const COMPONENT_FIXTURE = `
<Carousel>
  <Image alt="Gallery carousel blank" />
</Carousel>

<Panorama>
  <Image alt="Gallery panorama blank" />
</Panorama>

<Panorama>
  <Image src={placeholder1} alt="Gallery panorama" />
</Panorama>

<Carousel>
  <Image src={placeholder1} alt="Gallery carousel one" />
  <Image src={placeholder1} alt="Gallery carousel two" />
</Carousel>

<Video alt="Gallery video blank" />

<Attachments>
  - [Gallery file](https://example.org/file.zip)
</Attachments>
`;

type Mode = "idle" | "selected" | "inspector";

type ComponentState = {
	name: string;
	mode: Mode;
	locate: (page: Page) => Locator;
	settings?: string;
};

export const blankIn = (outer: string) => (page: Page) =>
	componentNamed(page, outer)
		.filter({ has: page.locator(".is-blank") })
		.last();

const blankImageIn = (outer: string) => (page: Page) =>
	blankIn(outer)(page).locator(".postkit-component.is-blank").first();

const imageIn = (outer: Locator) =>
	outer.locator('.postkit-component[data-component="Image"]').first();

export const panoramaImage = (page: Page) =>
	imageIn(componentNamed(page, "Panorama").last());

export const imageCarousel = (page: Page) =>
	componentNamed(page, "Carousel")
		.filter({ hasNot: page.locator(".is-blank") })
		.first();

export const carouselImage = (page: Page) => imageIn(imageCarousel(page));

const first = (name: string) => (page: Page) =>
	componentNamed(page, name).first();

export const COMPONENT_STATES: ComponentState[] = [
	{ name: "carousel-blank", mode: "idle", locate: blankIn("Carousel") },
	{
		name: "carousel-selected",
		mode: "selected",
		locate: blankImageIn("Carousel"),
	},
	{
		name: "carousel-inspector",
		mode: "inspector",
		locate: blankImageIn("Carousel"),
		settings: "Image settings",
	},
	{ name: "carousel-image-selected", mode: "selected", locate: carouselImage },
	{ name: "panorama-blank", mode: "idle", locate: blankIn("Panorama") },
	{ name: "panorama-selected", mode: "selected", locate: panoramaImage },
	{
		name: "panorama-inspector",
		mode: "inspector",
		locate: panoramaImage,
		settings: "Image settings",
	},
	{
		name: "video-blank",
		mode: "idle",
		locate: (page) =>
			page
				.locator(
					'.postkit-content .postkit-component[data-component="Video"].is-blank',
				)
				.first(),
	},
	...(["Embed", "RichLink", "Image", "Callout"] as const).map(
		(name): ComponentState => ({
			name: `${name.toLowerCase()}-inspector`,
			mode: "inspector",
			locate: first(name),
			settings: `${name === "RichLink" ? "Rich link" : name} settings`,
		}),
	),
	{
		name: "attachments-selected",
		mode: "selected",
		locate: first("Attachments"),
	},
];

export const selectNode = async (target: Locator) => {
	const pos = await posOf(target);
	if (pos < 0) throw new Error("no node for the gallery target");
	await target.page().evaluate((anchor) => {
		const view = window.__postkit!.view;
		const selection = Object.getPrototypeOf(view.state.selection.constructor);
		view.focus();
		view.dispatch(
			view.state.tr.setSelection(
				selection.fromJSON(view.state.doc, { type: "node", anchor }),
			),
		);
	}, pos);
};

const union = async (targets: Locator[], page: Page) => {
	const boxes = (await Promise.all(targets.map((t) => t.boundingBox()))).filter(
		(box) => box !== null,
	);
	const size = page.viewportSize()!;
	const left = Math.max(0, Math.min(...boxes.map((box) => box.x)) - 16);
	const top = Math.max(0, Math.min(...boxes.map((box) => box.y)) - 16);
	const right = Math.min(
		size.width,
		Math.max(...boxes.map((box) => box.x + box.width)) + 16,
	);
	const bottom = Math.min(
		size.height,
		Math.max(...boxes.map((box) => box.y + box.height)) + 16,
	);
	return { x: left, y: top, width: right - left, height: bottom - top };
};

export const shootState = async (page: Page, state: ComponentState) => {
	const target = state.locate(page);
	await target.scrollIntoViewIfNeeded();
	await page.mouse.move(2, 2);
	if (state.mode !== "idle") await selectNode(target);
	const dialog = state.settings
		? page.getByRole("dialog", { name: state.settings })
		: null;
	if (dialog && state.mode === "inspector") {
		const blank = await target.locator("[data-blank-card]").count();
		await page.keyboard.press(blank ? "ControlOrMeta+Enter" : "Enter");
		await expect(dialog).toBeVisible();
	}
	await settleFrames(page);
	await mkdir(galleryDirectory, { recursive: true });
	await eachTheme(page, async (theme) => {
		const shown =
			state.mode === "inspector" && dialog ? [target, dialog] : [target];
		await page.screenshot({
			path: galleryFile(`component-${state.name}`, theme),
			clip: await union(shown, page),
			animations: "disabled",
			caret: "hide",
		});
	});
	await page.keyboard.press("Escape");
	await page.keyboard.press("Escape");
	await settleFrames(page);
};

export const componentReport = (since: number) =>
	Promise.all(
		COMPONENT_STATES.map(async ({ name }) => {
			const fresh = await Promise.all(
				["light", "dark"].map((theme) =>
					freshShot(`component-${name}`, theme, since),
				),
			);
			return { name, fresh: fresh.every(Boolean) };
		}),
	);
