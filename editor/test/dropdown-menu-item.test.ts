import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import "./dom";
import { clientModule, useSvelteClient } from "./svelte-client";

type Svelte = typeof import("svelte");

useSvelteClient();

let svelte: Svelte;
let Fixture: Parameters<Svelte["mount"]>[0];
let mounted: Record<string, unknown> | undefined;

beforeAll(async () => {
	svelte = (await clientModule("svelte", import.meta.path)) as Svelte;
	Fixture = (await import("./menu-item-fixture.svelte")).default as never;
});

afterEach(() => {
	if (mounted) svelte.unmount(mounted);
	mounted = undefined;
	document.body.innerHTML = "";
});

const flush = async () => {
	for (let round = 0; round < 3; round++) {
		svelte.flushSync();
		await Bun.sleep(0);
	}
};

const open = async () => {
	const picked: string[] = [];
	mounted = svelte.mount(Fixture, { target: document.body, props: { picked } });
	await flush();
	const row = (name: string) =>
		[...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
			(item) => item.textContent?.trim() === name,
		)!;
	expect(row("Insert below")).toBeDefined();
	return { picked, row };
};

describe("dropdown menu item", () => {
	test("a plain disabled row stays bits-disabled", async () => {
		const { row } = await open();
		const move = row("Move up");
		expect(move.hasAttribute("data-disabled")).toBe(true);
		expect(move.getAttribute("aria-disabled")).toBe("true");
	});

	test("a row with a reason is aria-disabled but reachable", async () => {
		const { row } = await open();
		const remove = row("Delete row");
		expect(remove.getAttribute("aria-disabled")).toBe("true");
		expect(remove.hasAttribute("data-disabled")).toBe(false);
		expect(remove.getAttribute("data-variant")).toBe("destructive");
		expect(remove.className).toContain(
			"aria-disabled:data-[variant=destructive]:text-popover-foreground",
		);
	});

	test("choosing a row with a reason runs nothing and keeps the menu", async () => {
		const { picked, row } = await open();
		row("Delete row").click();
		await flush();
		row("Delete row").dispatchEvent(
			new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
		);
		await flush();
		expect(picked).toEqual([]);
		expect(row("Delete row").isConnected).toBe(true);
		row("Insert below").click();
		await flush();
		expect(picked).toEqual(["insert"]);
	});

	test("an enabled row keeps aria-disabled false", async () => {
		const { row } = await open();
		expect(row("Insert below").getAttribute("aria-disabled")).toBe("false");
	});
});
