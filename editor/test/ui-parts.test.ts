import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { compile } from "svelte/compiler";
import { scanClasses } from "../../frontend/tools/postkit/lint/token-classes";

const UI = join(import.meta.dir, "../src/lib/components/ui");

const files = (folder: string): string[] =>
	readdirSync(folder).flatMap((name) => {
		const full = join(folder, name);
		return statSync(full).isDirectory() ? files(full) : [full];
	});

const source = (relative: string) => readFileSync(join(UI, relative), "utf8");

const classesOf = (relative: string, start: string) => {
	const text = source(relative);
	const at = text.indexOf(start);
	return text.slice(at, text.indexOf("defaultVariants", at));
};

describe("installed parts use the z tokens of 00 §3.11", () => {
	test("no part writes a literal z-index", () => {
		const literal = files(UI).flatMap((file) =>
			scanClasses(readFileSync(file, "utf8"))
				.filter(({ rule }) => rule === "z-index")
				.map(({ value }) => `${file.slice(UI.length)} ${value}`),
		);
		expect(literal).toEqual([]);
	});

	test.each([
		["dropdown-menu/dropdown-menu-content.svelte", "popover"],
		["popover/popover-content.svelte", "popover"],
		["hover-card/hover-card-content.svelte", "popover"],
		["select/select-content.svelte", "popover"],
		["dialog/dialog-content.svelte", "dialog"],
		["dialog/dialog-overlay.svelte", "dialog"],
		["alert-dialog/alert-dialog-content.svelte", "dialog"],
		["alert-dialog/alert-dialog-overlay.svelte", "dialog"],
		["sheet/sheet-overlay.svelte", "dialog"],
		["tooltip/tooltip-content.svelte", "tooltip"],
	])("%s sits on the %s layer", (file, layer) => {
		expect(source(file)).toContain(`z-(--postkit-z-${layer})`);
	});
});

describe("toggle and toggle-group", () => {
	const toggle = classesOf("toggle/toggle.svelte", "toggleVariants = tv(");

	test("32 tall with text at px-3, a 24 compact size, no 28 or 36", () => {
		expect(toggle).toContain('default: "h-8 min-w-8 px-3"');
		expect(toggle).toContain('icon: "size-8 min-w-8 px-0"');
		expect(toggle).toMatch(/xs: "h-6 min-w-6/);
		expect(toggle).not.toMatch(/\bh-7\b|\bh-9\b|\bsm:|\blg:/);
	});

	test("hover is neutral, pressed is the gold --postkit-on with a ring inset", () => {
		for (const name of [
			"hover:bg-postkit-hover",
			"data-[state=on]:bg-postkit-on",
			"data-[state=on]:inset-ring-ring",
			"aria-pressed:bg-postkit-on",
			"focus-ring",
			"rounded-md",
		])
			expect(toggle).toContain(name);
		expect(toggle).not.toContain("ring-[3px]");
	});

	test("a disabled segment keeps pointer events, so its reason tooltip can show", () => {
		expect(toggle).not.toContain("disabled:pointer-events-none");
		expect(toggle).toContain("aria-disabled:opacity-50");
	});

	test("joined segments round only their outer corners at radius 6", () => {
		const item = source("toggle-group/toggle-group-item.svelte");
		expect(item).toContain("first-of-type:rounded-l-md");
		expect(item).toContain("last-of-type:rounded-r-md");
		expect(item).not.toMatch(/:(first|last):/);
		expect(item).not.toContain("rounded-l-lg");
	});
});

describe("item: the 44-px media row of 00 §4.1", () => {
	const item = classesOf("item/item.svelte", "itemVariants = tv(");
	const media = classesOf("item/item-media.svelte", "itemMediaVariants = tv(");

	test("44 tall at the default size, 32 for one-line rows, 8 inset and gap", () => {
		expect(item).toContain('default: "min-h-11 gap-2 px-2 py-1"');
		expect(item).toContain('sm: "min-h-8 gap-2 px-2"');
		expect(item).toContain("rounded-md");
	});

	test("hover and drag use the row tokens", () => {
		expect(item).toContain("hover:bg-postkit-hover");
		expect(item).toContain("data-dragging:bg-postkit-block-selected");
	});

	test("the thumbnail is 32 at radius 6", () => {
		expect(media).toContain("size-8 overflow-hidden rounded-md");
	});

	test("name and meta are one line each, 14/20 and 12/16", () => {
		expect(source("item/item-title.svelte")).toContain(
			"truncate text-chrome-sm",
		);
		expect(source("item/item-description.svelte")).toContain(
			"truncate text-left text-chrome-xs text-muted-foreground",
		);
	});
});

describe("toasts never overflow (panels §18)", () => {
	const sonner = source("sonner/sonner.svelte");
	const css = (
		compile(sonner, { filename: "sonner.svelte" }).css?.code ?? ""
	).replace(/\s+/g, " ");
	const rule = (selectorEnd: string) => {
		const at = css.indexOf(`${selectorEnd} {`);
		expect(at).toBeGreaterThan(-1);
		return css.slice(at, css.indexOf("}", at));
	};

	test("radius 10 from the --radius-xl token and padding 12 on the E1 shadow", () => {
		expect(sonner).toContain("--border-radius: var(--radius-xl);");
		expect(sonner).not.toMatch(/--border-radius: \d/);
		const app = readFileSync(join(UI, "../../../styles/app.css"), "utf8");
		expect(app).toContain("--radius-xl: 10px;");
		const toast = rule('li[data-sonner-toast].cn-toast[data-styled="true"]');
		expect(toast).toContain("padding: 12px");
		expect(toast).toContain("box-shadow: var(--postkit-elevation)");
		expect(toast).toContain("align-items: flex-start");
	});

	test("the title clamps at 2 lines and the description at 3, and long paths wrap", () => {
		expect(rule("[data-title]")).toContain("-webkit-line-clamp: 2");
		expect(rule("[data-description]")).toContain("-webkit-line-clamp: 3");
		const both = rule(":is([data-title], [data-description])");
		expect(both).toContain("overflow-wrap: anywhere");
		expect(both).toContain("overflow: hidden");
	});

	test("every toast rule is global and outranks the earlier chrome.css padding", () => {
		expect(css).not.toMatch(/svelte-[a-z0-9]+/);
		expect(css).toContain(
			'[data-sonner-toaster].toaster li[data-sonner-toast].cn-toast[data-styled="true"]',
		);
	});
});
