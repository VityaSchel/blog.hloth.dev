import type { Page } from "@playwright/test";
import { blockRoots } from "./edge-grid";

export type ChromeGroup = {
	id: string;
	names: string[];
	part?: [number, number];
};

export const CHROME_GROUPS: ChromeGroup[] = [
	{ id: "callouts, first half", names: ["Callout"], part: [0, 2] },
	{ id: "callouts, second half", names: ["Callout"], part: [1, 2] },
	{ id: "images and carousels", names: ["Image", "Carousel", "Panorama"] },
	{ id: "embeds, videos and links", names: ["Embed", "Video", "RichLink"] },
	{ id: "attachments and the rest", names: [] },
];

const named = new Set(CHROME_GROUPS.flatMap((group) => group.names));

export const rootNames = (page: Page) =>
	blockRoots(page).evaluateAll((roots) =>
		roots.map((root) => root.getAttribute("data-component") ?? "inline"),
	);

const inGroup = (group: ChromeGroup, name: string, ordinal: number) => {
	if (!group.names.length) return !named.has(name);
	if (!group.names.includes(name)) return false;
	return !group.part || ordinal % group.part[1] === group.part[0];
};

export const groupIndices = async (page: Page, group: ChromeGroup) => {
	const seen = new Map<string, number>();
	return (await rootNames(page)).flatMap((name, index) => {
		const ordinal = seen.get(name) ?? 0;
		seen.set(name, ordinal + 1);
		return inGroup(group, name, ordinal) ? [index] : [];
	});
};
