import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import "./dom";
import { clientModule, useSvelteClient } from "./svelte-client";
import { sheetContentClass } from "../src/lib/components/ui/sheet/sheet-variants";

type Svelte = typeof import("svelte");

useSvelteClient();

let svelte: Svelte;
let Fixture: Parameters<Svelte["mount"]>[0];
let mounted: Record<string, unknown> | undefined;

beforeAll(async () => {
	svelte = (await clientModule("svelte", import.meta.path)) as Svelte;
	Fixture = (await import("./sheet-fixture.svelte")).default as never;
});

afterEach(() => {
	if (mounted) svelte.unmount(mounted);
	mounted = undefined;
	document.body.innerHTML = "";
	document.body.removeAttribute("style");
});

const flush = async () => {
	for (let round = 0; round < 4; round++) {
		svelte.flushSync();
		await Bun.sleep(0);
	}
};

const mount = async (props: Record<string, unknown> = {}) => {
	document.body.innerHTML = "";
	const outside = document.createElement("input");
	outside.id = "before";
	document.body.append(outside);
	outside.focus();
	mounted = svelte.mount(Fixture, { target: document.body, props });
	await flush();
	const sheet = document.querySelector<HTMLElement>(".test-sheet");
	expect(sheet).not.toBeNull();
	return { sheet: sheet!, outside };
};

describe("the Inspector bottom sheet is non-modal", () => {
	test("it is a dialog that says it is not modal, labelled by its title", async () => {
		const { sheet } = await mount();
		expect(sheet.getAttribute("role")).toBe("dialog");
		expect(sheet.getAttribute("aria-modal")).toBe("false");
		const title = document.getElementById(
			sheet.getAttribute("aria-labelledby")!,
		);
		expect(title?.textContent).toBe("Image · f0a77f26.avif");
		expect(sheet.dataset.side).toBe("bottom");
	});

	test("no overlay, no scroll lock, and focus stays where it was", async () => {
		const { outside } = await mount();
		expect(document.querySelector("[data-slot=sheet-overlay]")).toBeNull();
		expect(document.body.style.overflow).not.toBe("hidden");
		expect(document.activeElement).toBe(outside);
	});

	test("it sits on the panel layer, docked to the bottom with top corners of 10", async () => {
		const { sheet } = await mount();
		for (const name of [
			"z-(--postkit-z-panel)",
			"bottom-0",
			"inset-x-0",
			"rounded-t-xl",
			"max-h-[50vh]",
			"bg-popover",
			"shadow-(--postkit-elevation)",
			"ring-border",
		])
			expect(sheet.classList.contains(name)).toBe(true);
	});

	test("the modal form keeps an overlay on the dialog layer", async () => {
		const { sheet } = await mount({ modal: true });
		expect(sheet.getAttribute("aria-modal")).toBe("true");
		const overlay = document.querySelector("[data-slot=sheet-overlay]");
		expect(overlay?.classList.contains("z-(--postkit-z-dialog)")).toBe(true);
		expect(sheet.classList.contains("z-(--postkit-z-dialog)")).toBe(true);
	});
});

describe("sheet classes", () => {
	test("every side stays on the radius and z tokens", () => {
		for (const side of ["top", "right", "bottom", "left"] as const) {
			const classes = sheetContentClass({ side });
			expect(classes).toMatch(/rounded-[tblr]-xl/);
			expect(classes).toContain("z-(--postkit-z-panel)");
			expect(classes).not.toMatch(/\bz-\d/);
		}
	});
});
