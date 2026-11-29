import type { FakeHost } from "./FakeHost";
import type { ReadyReport } from "./ready";
import { catalog } from "./catalog";

export type Group = "chrome" | "content" | "panels";
export type Width = 720 | 1280 | 1600;
export type Theme = "light" | "dark";

export type HostCall =
	| { media: "step"; status: Record<string, unknown> }
	| { media: "sent"; loaded: number; total: number }
	| { media: "fail" | "finish"; response?: Record<string, unknown> }
	| { media: "cancelAck" | "silence"; ms?: number }
	| { save: "fail" | "delay"; count: number }
	| { save: "offline" | "conflict" }
	| { watch: "diverge" };

type Point = { x: number; y: number };

export type Drag = {
	from: string;
	at?: Point;
	to: string;
	toAt?: Point;
	hold?: boolean;
};

export type Action =
	| { hover: string }
	| { click: string; at?: { x: number; y: number } }
	| { dblclick: string }
	| { contextmenu: string; at?: { x: number; y: number } }
	| { focus: string }
	| { press: string }
	| { command: string }
	| { type: string }
	| { paste: string }
	| { wait: string }
	| { scroll: string }
	| { gone: string }
	| { decoded: string }
	| { tick: number }
	| { select: { in: string; text: string; collapse?: "end" } }
	| { choose: { click: string; files: { name: string; from: string }[] } }
	| { drag: Drag }
	| HostCall;

export type StoryState = {
	props?: Record<string, unknown>;
	actions?: Action[];
	ariaOnly?: boolean;
	widths?: Width[];
	masks?: string[];
	flatten?: string[];
	waive?: Record<string, string>;
};

type StoryBase = {
	id: string;
	group: Group;
	widths?: Width[];
	capture?: string[];
	maxDiffPixelRatio?: number;
	masks?: string[];
	waive?: Record<string, string>;
	contract?: string | { na: string };
	states: Record<string, StoryState>;
};

export type ViewStory = StoryBase & {
	kind: "view";
	view: () => Promise<{ default: unknown }>;
};

export type SceneStory = StoryBase & {
	kind: "scene";
	fixture: string;
};

export type Story = ViewStory | SceneStory;

export type PlannedState = {
	name: string;
	ariaOnly: boolean;
	widths: Width[];
	actions: Action[];
	masks?: string[];
	flatten?: string[];
	waive?: Record<string, string>;
};

export type PlannedStory = {
	id: string;
	kind: Story["kind"];
	group: Group;
	capture: string[];
	maxDiffPixelRatio?: number;
	masks: string[];
	waive: Record<string, string>;
	states: PlannedState[];
};

export const DEFAULT_WIDTHS: Width[] = [720];
export const THEMES: Theme[] = ["light", "dark"];
export const CAPTURE = "[data-gallery-capture]";
const STORY_ID = /^[a-z][a-z0-9-]*$/;

export const stories: Story[] = catalog;

export const findStory = (id: string, list: Story[] = stories) =>
	list.find((entry) => entry.id === id);

export const stateNames = (entry: Story) => Object.keys(entry.states);

export const planStory = (entry: Story): PlannedStory => ({
	id: entry.id,
	kind: entry.kind,
	group: entry.group,
	capture: entry.capture ?? [CAPTURE],
	maxDiffPixelRatio: entry.maxDiffPixelRatio,
	masks: entry.masks ?? [],
	waive: entry.waive ?? {},
	states: Object.entries(entry.states).map(([name, state]) => ({
		name,
		ariaOnly: state.ariaOnly === true,
		widths: state.widths ?? entry.widths ?? DEFAULT_WIDTHS,
		actions: state.actions ?? [],
		...(state.masks ? { masks: state.masks } : {}),
		...(state.waive ? { waive: state.waive } : {}),
		...(state.flatten ? { flatten: state.flatten } : {}),
	})),
});

export const galleryPlan = (list: Story[] = stories) => list.map(planStory);

export const registryProblems = (list: Story[] = stories) => {
	const problems: string[] = [];
	const seen = new Set<string>();
	for (const entry of list) {
		if (!STORY_ID.test(entry.id)) problems.push(`${entry.id}: bad story id`);
		if (seen.has(entry.id)) problems.push(`${entry.id}: duplicate story id`);
		seen.add(entry.id);
		const names = stateNames(entry);
		if (!names.length) problems.push(`${entry.id}: no states`);
		for (const name of names)
			if (!STORY_ID.test(name))
				problems.push(`${entry.id}/${name}: bad state name`);
		for (const state of planStory(entry).states)
			if (!state.widths.includes(720))
				problems.push(`${entry.id}/${state.name}: every state shoots at 720`);
	}
	return problems;
};

export const goldenName = (
	storyId: string,
	state: string,
	width: Width,
	theme: Theme,
) => `${storyId}/${state}.${width}.${theme}.png`;

export const ariaName = (storyId: string, state: string) =>
	`${storyId}/${state}.aria.yml`;

export const expectedGoldens = (list: PlannedStory[]) =>
	list.flatMap((entry) =>
		entry.states.flatMap((state) => [
			ariaName(entry.id, state.name),
			...(state.ariaOnly
				? []
				: state.widths.flatMap((width) =>
						THEMES.map((theme) =>
							goldenName(entry.id, state.name, width, theme),
						),
					)),
		]),
	);

export type GalleryApi = {
	story: string | null;
	states: string[];
	plan: PlannedStory[];
	current: () => string;
	mounted: () => boolean;
	ready: () => Promise<ReadyReport>;
	setState: (name: string) => Promise<void>;
	setTheme: (theme: Theme) => Promise<void>;
	media: FakeHost["media"];
	save: FakeHost["save"];
	watch: FakeHost["watch"];
};

declare global {
	interface Window {
		__gallery?: GalleryApi;
	}
}
