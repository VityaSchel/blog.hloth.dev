import { expect, test } from "bun:test";
import {
	expectedGoldens,
	findStory,
	galleryPlan,
	goldenName,
	registryProblems,
	type Story,
} from "../src/gallery/registry";

const view = (id: string, states: Story["states"]): Story => ({
	id,
	kind: "view",
	group: "chrome",
	view: async () => ({ default: null }),
	states,
});

const PROOF = [
	"hint-tooltip",
	"block-gutter",
	"block-menu",
	"insert-palette",
	"formatting-toolbar",
	"link-editor",
	"inspector-shell",
	"source-dialog",
	"status-pill",
	"conflict-dialog",
	"toast",
	"upload-card",
	"asset-field",
	"blank-cards",
	"title",
];

test("the registry lists the 15 proof stories without problems", () => {
	const ids = galleryPlan().map((story) => story.id);
	expect(ids.filter((id) => PROOF.includes(id))).toEqual(PROOF);
	expect(registryProblems()).toEqual([]);
	expect(findStory("block-gutter")?.kind).toBe("scene");
	expect(findStory("hint-tooltip")?.kind).toBe("view");
	expect(findStory("nope")).toBeUndefined();
});

test("the plan fills widths, capture and actions", () => {
	const plan = galleryPlan();
	const tooltip = plan.find((story) => story.id === "hint-tooltip")!;
	const gutter = plan.find((story) => story.id === "block-gutter")!;
	expect(tooltip.capture).toEqual(["[data-gallery-capture]"]);
	expect(tooltip.states.find((state) => state.name === "rest")).toEqual({
		name: "rest",
		ariaOnly: false,
		widths: [720],
		actions: [],
	});
	const title = plan.find((story) => story.id === "title")!;
	expect(title.states.find((state) => state.name === "focus")?.ariaOnly).toBe(
		true,
	);
	expect(gutter.states.find((state) => state.name === "rest")?.widths).toEqual([
		720, 1280,
	]);
	expect(
		gutter.states.find((state) => state.name === "long-heading")?.widths,
	).toEqual([720]);
	expect(
		gutter.states.find((state) => state.name === "hover-grip")?.actions,
	).toHaveLength(3);
});

test("a state can replace the story masks and flatten images instead", () => {
	const carousel = galleryPlan().find((story) => story.id === "carousel")!;
	const rest = carousel.states.find((state) => state.name === "default")!;
	const selected = carousel.states.find(
		(state) => state.name === "carousel-selected",
	)!;
	expect(carousel.masks.length).toBeGreaterThan(0);
	expect(rest.masks).toEqual([]);
	expect(rest.flatten).toEqual([".ProseMirror > .postkit-strip img"]);
	expect(selected.masks).toBeUndefined();
	expect(selected.flatten).toBeUndefined();
});

test("expected goldens: an ariaOnly state has only its ARIA file, others both themes per width", () => {
	const story = view("tip", {
		rest: { ariaOnly: true },
		open: {},
		wide: { widths: [720, 1280] },
	});
	expect(expectedGoldens(galleryPlan([story]))).toEqual([
		"tip/rest.aria.yml",
		"tip/open.aria.yml",
		"tip/open.720.light.png",
		"tip/open.720.dark.png",
		"tip/wide.aria.yml",
		"tip/wide.720.light.png",
		"tip/wide.720.dark.png",
		"tip/wide.1280.light.png",
		"tip/wide.1280.dark.png",
	]);
	expect(goldenName("block-gutter", "rest", 1280, "dark")).toBe(
		"block-gutter/rest.1280.dark.png",
	);
});

test("registry problems: bad ids, duplicates, empty stories and missing 720", () => {
	const list = [
		view("Bad Id", { open: {} }),
		view("menu", { open: {} }),
		view("menu", { "Open State": {} }),
		view("empty", {}),
		view("wide", { open: { widths: [1280] } }),
	];
	expect(registryProblems(list)).toEqual([
		"Bad Id: bad story id",
		"menu: duplicate story id",
		"menu/Open State: bad state name",
		"empty: no states",
		"wide/open: every state shoots at 720",
	]);
});
