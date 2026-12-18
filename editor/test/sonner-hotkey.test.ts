import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import "./dom";
import { clientModule, useSvelteClient } from "./svelte-client";

type Svelte = typeof import("svelte");
type Sonner = typeof import("svelte-sonner");

useSvelteClient();

let svelte: Svelte;
let sonner: Sonner;
let Toaster: Parameters<Svelte["mount"]>[0];
let mounted: Record<string, unknown> | undefined;

beforeAll(async () => {
	svelte = (await clientModule("svelte", import.meta.path)) as Svelte;
	sonner = (await clientModule("svelte-sonner", import.meta.path)) as Sonner;
	Toaster = (await import("../src/lib/components/ui/sonner/sonner.svelte"))
		.default as never;
});

afterEach(() => {
	sonner.toast.dismiss();
	if (mounted) svelte.unmount(mounted);
	mounted = undefined;
	document.body.innerHTML = "";
});

const flush = async () => {
	svelte.flushSync();
	await Bun.sleep(0);
	svelte.flushSync();
};

const render = async (
	component: Parameters<Svelte["mount"]>[0],
	props: Record<string, unknown> = {},
) => {
	mounted = svelte.mount(component, { target: document.body, props });
	await flush();
	sonner.toast("Saved");
	await flush();
	const list = document.querySelector<HTMLElement>("[data-sonner-toaster]");
	expect(list).not.toBeNull();
	return list!;
};

const press = async (code: string, key: string, modifiers: string[]) => {
	const event = new KeyboardEvent("keydown", {
		code,
		key,
		bubbles: true,
		cancelable: true,
		altKey: modifiers.includes("alt"),
		ctrlKey: modifiers.includes("ctrl"),
		metaKey: modifiers.includes("meta"),
		shiftKey: modifiers.includes("shift"),
	});
	document.dispatchEvent(event);
	await flush();
};

const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((letter) => [
	`Key${letter}`,
	letter.toLowerCase(),
]);
const digits = [..."0123456789"].map((digit) => [`Digit${digit}`, digit]);
const named = [
	["Escape", "Escape"],
	["Tab", "Tab"],
	["Enter", "Enter"],
	["Space", " "],
	["Backspace", "Backspace"],
	["Slash", "/"],
	["ArrowUp", "ArrowUp"],
	["ArrowDown", "ArrowDown"],
	["F6", "F6"],
	["F10", "F10"],
	["", "Unidentified"],
	["", "Process"],
	["AltLeft", "Alt"],
];
const chords = [
	[],
	["alt"],
	["meta"],
	["ctrl"],
	["shift"],
	["alt", "meta"],
	["ctrl", "meta"],
	["ctrl", "alt"],
	["shift", "meta"],
	["alt", "ctrl", "meta", "shift"],
];

const focusedList = (list: HTMLElement) =>
	document.activeElement === list ||
	list.contains(document.activeElement) ||
	list.querySelector('[data-expanded="true"]') !== null;

describe("sonner hotkey", () => {
	test("the stock toaster takes ⌥T, so the probe can see a focus", async () => {
		const list = await render(sonner.Toaster as never);
		await press("KeyT", "†", ["alt"]);
		expect(focusedList(list)).toBe(true);
	});

	test("no ordinary key or chord focuses the editor's toaster", async () => {
		const list = await render(Toaster);
		const misses: string[] = [];
		for (const [code, key] of [...letters, ...digits, ...named])
			for (const modifiers of chords) {
				await press(code, key, modifiers);
				if (focusedList(list)) misses.push([...modifiers, code].join("+"));
			}
		expect(misses).toEqual([]);
	});

	test("the toast region has a plain name with no trailing space", async () => {
		await render(Toaster);
		const region = document.querySelector("section[aria-live]");
		expect(region?.getAttribute("aria-label")).toBe("Editor notifications");
	});

	test("a caller cannot hand the toaster a pressable hotkey", async () => {
		const list = await render(Toaster, { hotkey: ["altKey", "KeyT"] });
		await press("KeyT", "†", ["alt"]);
		expect(focusedList(list)).toBe(false);
	});
});
