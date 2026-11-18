import { afterEach, describe, expect, test } from "bun:test";
import "./dom";

const { FocusRegions, regionStep } = await import(
	"../src/ui/regions/focus-regions"
);
const { entryById } = await import("../src/commands/registry");
const { chordKeys, formatKeys } = await import("../src/ui/primitives/shortcut");
const { regionHint } = await import("../src/ui/regions/region-hint");

type Init = Partial<KeyboardEventInit> & { key: string; code: string };

const press = (init: Init) => ({
	metaKey: false,
	ctrlKey: false,
	altKey: false,
	shiftKey: false,
	...init,
});

const NEXT = { key: "j", code: "KeyJ", ctrlKey: true, metaKey: true };

afterEach(() => document.body.replaceChildren());

const box = (html: string) => {
	const element = document.body.appendChild(document.createElement("div"));
	element.innerHTML = html;
	return element;
};

const scene = () => {
	const text = box('<div contenteditable="true">text</div>');
	const uploads = box('<div tabindex="0" data-card="a">IMG_1.heic</div>');
	const inspector = box(
		'<button>Close</button><input id="alt"><input id="title">',
	);
	const own = (element: HTMLElement) => () => [element];
	const regions = new FocusRegions([
		{ id: "inspector", roots: own(inspector) },
		{ id: "document", roots: own(text.firstElementChild as HTMLElement) },
		{ id: "uploads", roots: own(uploads) },
	]);
	return { text, uploads, inspector, regions };
};

const ROWS: [string, Init, 0 | 1 | -1][] = [
	["⌃⌘J", NEXT, 1],
	["⌃⌘J on the Russian layout", { ...NEXT, key: "о" }, 1],
	["⇧⌃⌘J", { ...NEXT, key: "J", shiftKey: true }, -1],
	["⇧⌃⌘J on the Russian layout", { ...NEXT, key: "О", shiftKey: true }, -1],
	["F6", { key: "F6", code: "F6" }, 1],
	["⇧F6", { key: "F6", code: "F6", shiftKey: true }, -1],
	["⌘J (Firefox downloads)", { key: "j", code: "KeyJ", metaKey: true }, 0],
	["⌃J", { key: "j", code: "KeyJ", ctrlKey: true }, 0],
	["a plain j", { key: "j", code: "KeyJ" }, 0],
	["о typed on KeyJ", { key: "о", code: "KeyJ" }, 0],
	["⌃⌘K", { key: "k", code: "KeyK", ctrlKey: true, metaKey: true }, 0],
];

describe("region keys match by event.code", () => {
	for (const [name, init, step] of ROWS)
		test(name, () => {
			expect(regionStep(press(init), "mac")).toBe(step);
		});

	test("tooltips show ⌃⌘J; F6 is the second chord, listed only in the sheet", () => {
		expect(entryById("region.next")?.keys).toEqual(["Ctrl-Mod-j", "F6"]);
		expect(entryById("region.previous")?.keys).toEqual([
			"Shift-Ctrl-Mod-j",
			"Shift-F6",
		]);
		const [shown] = chordKeys("region.next", { platform: "mac" });
		expect(formatKeys(shown, "mac")).toBe("⌃⌘J");
		expect(regionHint("mac")).toBe("⌃⌘J jumps to the text and back");
		expect(chordKeys("region.next", { platform: "mac", all: true })).toEqual([
			"Ctrl-Mod-j",
			"F6",
		]);
	});
});

describe("region order", () => {
	test("document, Uploads, Inspector, whatever order they are declared in", () => {
		const { regions } = scene();
		expect(regions.present().map(({ id }) => id)).toEqual([
			"document",
			"uploads",
			"inspector",
		]);
	});

	test("next walks the order and wraps; previous walks back", () => {
		const { text, uploads, inspector, regions } = scene();
		const editable = text.firstElementChild as HTMLElement;
		editable.focus();
		expect(regions.move(1, document.activeElement)).toBe("uploads");
		expect(document.activeElement).toBe(uploads.firstElementChild);
		expect(regions.move(1, document.activeElement)).toBe("inspector");
		expect(document.activeElement).toBe(inspector.querySelector("button"));
		expect(regions.move(1, document.activeElement)).toBe("document");
		expect(document.activeElement).toBe(editable);
		expect(regions.move(-1, document.activeElement)).toBe("inspector");
		expect(regions.move(-1, document.activeElement)).toBe("uploads");
		expect(regions.move(-1, document.activeElement)).toBe("document");
	});

	test("a region with no focusable control is skipped", () => {
		const { text, uploads, regions } = scene();
		uploads.innerHTML =
			"<span>IMG_1.heic</span><button disabled>Retry</button>";
		(text.firstElementChild as HTMLElement).focus();
		expect(regions.present().map(({ id }) => id)).toEqual([
			"document",
			"inspector",
		]);
		expect(regions.move(1, document.activeElement)).toBe("inspector");
		expect(regions.move(-1, document.activeElement)).toBe("document");
	});

	test("a region with no roots is skipped, and one region alone stays put", () => {
		const text = box('<div contenteditable="true">text</div>');
		const editable = text.firstElementChild as HTMLElement;
		const regions = new FocusRegions([
			{ id: "document", roots: () => [editable] },
			{ id: "inspector", roots: () => [] },
		]);
		editable.focus();
		expect(regions.move(1, document.activeElement)).toBe("document");
		expect(document.activeElement).toBe(editable);
	});

	test("from outside every region, next enters the first and previous the last", () => {
		const { regions } = scene();
		expect(regions.move(1, document.body)).toBe("document");
		expect(regions.move(-1, document.body)).toBe("inspector");
	});
});
