import type { Locator, Page } from "@playwright/test";
import { openHeaderSurface } from "./surfaces";
import { openListbox } from "./listbox";
import {
	calloutSettings,
	closeToolbarSurface,
	codeLanguage,
	collapse,
	escapeAll,
	footnoteInspector,
	handleMenu,
	handleSubmenu,
	handleSurface,
	imageInspector,
	inspectorEmoji,
	palette,
	paletteEmoji,
	selectAnchorWord,
	sourceDialog,
	toolbarSurface,
} from "./real-openers";

type RealSurface = {
	name: string;
	open: (page: Page) => Promise<Locator>;
	close?: (page: Page, surface: Locator) => Promise<void>;
};

const header = (name: string, button: string, dialog: string): RealSurface => ({
	name,
	open: (page) => openHeaderSurface(page, button, dialog),
});

const formatting = (
	name: string,
	button: string,
	role: "menu" | "dialog",
): RealSurface => ({
	name,
	open: (page) => toolbarSurface(page, button, role),
	close: closeToolbarSurface,
});

export const REAL_SURFACES: RealSurface[] = [
	header("banner", "Banner settings", "Banner settings"),
	header("date", "Edit published at:", "Published at:"),
	header("read-time", "Edit read time", "Read time"),
	{
		name: "category",
		open: (page) => openListbox(page, page.getByLabel("Category")),
	},
	{ name: "toolbar", open: selectAnchorWord, close: collapse },
	formatting("text-style", "Text style", "menu"),
	formatting("inline-style", "Inline style", "menu"),
	formatting("link", "Link", "dialog"),
	{
		name: "handle",
		open: handleSurface,
		close: (page) => page.mouse.move(0, 0),
	},
	{ name: "block-menu", open: handleMenu },
	{
		name: "submenu",
		open: handleSubmenu,
		close: (page) => escapeAll(page, page.getByRole("menu")),
	},
	{ name: "palette", open: palette },
	{ name: "palette-emoji", open: paletteEmoji },
	{ name: "inspector", open: calloutSettings },
	{
		name: "inspector-emoji",
		open: inspectorEmoji,
		close: (page) =>
			escapeAll(page, page.getByRole("dialog", { name: "Callout settings" })),
	},
	{ name: "image-inspector", open: imageInspector },
	{ name: "footnote-inspector", open: footnoteInspector },
	{ name: "code-language", open: codeLanguage },
	{ name: "source", open: sourceDialog },
];

export const surfaceNamed = (name: string) =>
	REAL_SURFACES.find((surface) => surface.name === name)!;

export const closeSurface = async (
	page: Page,
	surface: RealSurface,
	opened: Locator,
) => {
	if (surface.close) await surface.close(page, opened);
	else await escapeAll(page, opened);
};
