import { describe, expect, test } from "bun:test";
import { all, mountFixture, one, text, useMount } from "./primitives-mount";

useMount();

const row = (selector: string) => one(`${selector} [data-slot=menu-row]`);

describe("MenuRow render contract", () => {
	test("slot order: indicator, icon, label, then trigger, Kbd, value, chevron", async () => {
		await mountFixture("rows");
		const heading = row("#radio-heading");
		const slots = [...heading.querySelectorAll("[data-slot], svg")]
			.map((node) => node.getAttribute("data-slot") ?? "icon")
			.filter((slot) => slot !== "check" && !slot.startsWith("lucide"));
		expect(slots.slice(0, 2)).toEqual(["menu-row-indicator", "icon"]);
		const trailing = one(
			"#radio-heading [data-slot=menu-row-trailing]",
		).children;
		expect([...trailing].map((node) => node.getAttribute("data-slot"))).toEqual(
			["trigger", "shortcut"],
		);
		expect(text(trailing[0]!)).toBe("## ␣");
		expect(text(one("#radio-heading .sr-only"))).toBe("type ## and space");
	});

	test("the radio check sits in the left indicator column", async () => {
		await mountFixture("rows");
		const indicator = one("#radio-heading [data-slot=menu-row-indicator]");
		expect(indicator.querySelector("svg")).not.toBeNull();
		expect(indicator.className).toContain("size-4");
		const right = one(
			"#radio-heading [data-slot=dropdown-menu-radio-item-indicator]",
		);
		expect(right.className).toContain(
			"group-has-[[data-slot=menu-row]]/radio-item:hidden",
		);
	});

	test("a submenu row shows its value before a 12-px chevron", async () => {
		await mountFixture("rows");
		const trailing = one("#turn-into [data-slot=menu-row-trailing]");
		expect(
			[...trailing.children].map((node) => node.getAttribute("data-slot")),
		).toEqual(["menu-row-value", "menu-row-chevron"]);
		expect(text(one("#turn-into [data-slot=menu-row-value]"))).toBe(
			"Heading 2",
		);
		expect(
			one("#turn-into [data-slot=menu-row-chevron]").getAttribute("class"),
		).toContain("size-3");
		expect(trailing.className).toContain("text-muted-foreground!");
	});

	test("a description makes a 44-px two-line row", async () => {
		await mountFixture("rows");
		expect(row("#clear").getAttribute("data-lines")).toBe("2");
		expect(one("#clear").className).toContain("has-data-[lines=2]:h-11");
		expect(text(row("#clear"))).toBe(
			"Clear formatting Removes marks and links",
		);
	});

	test("two-line radio items and submenu triggers are 44 px too", async () => {
		await mountFixture("rows");
		expect(row("#radio-default").getAttribute("data-lines")).toBe("2");
		for (const id of ["#radio-default", "#turn-into"])
			expect(one(id).className).toContain("has-data-[lines=2]:h-11");
		expect(text(row("#radio-default"))).toBe(
			"Default No colon in the separator row",
		);
	});

	test("destructive rows mark themselves and rows without extras have no trailing slot", async () => {
		await mountFixture("rows");
		expect(row("#delete").getAttribute("data-destructive")).toBe("true");
		expect(all("#delete [data-slot=menu-row-trailing]")).toEqual([]);
		expect(all("#clear [data-slot=menu-row-indicator]")).toEqual([]);
	});
});

describe("CommandRow render contract", () => {
	test("two-line: description then trigger on line two, no item check", async () => {
		await mountFixture("rows");
		const heading = one("#cmd-heading [data-slot=command-row]");
		expect(heading.getAttribute("data-lines")).toBe("2");
		expect(text(heading)).toBe(
			"Heading 2 Section title · ## ␣ type ## and space",
		);
		expect(all("#cmd-heading [data-slot=kbd]")).toEqual([]);
		expect(one("#cmd-heading").className).toContain("has-data-[lines=2]:h-11");
		const check = one("#cmd-heading svg.cn-command-item-indicator");
		expect(check.getAttribute("class")).toContain(
			"group-has-[[data-slot=command-row]]/command-item:hidden",
		);
	});

	test("one line: trigger left of the Kbd", async () => {
		await mountFixture("rows");
		const bold = one("#cmd-bold [data-slot=command-row]");
		expect(bold.getAttribute("data-lines")).toBe("1");
		const slots = [...bold.children].map((node) =>
			node.getAttribute("data-slot"),
		);
		expect(slots.slice(-2)).toEqual(["trigger", "shortcut"]);
	});
});

describe("CommandFooter render contract", () => {
	test("hints in order with the verb, all Kbd, 28 tall", async () => {
		await mountFixture("rows", { verb: "Insert" });
		const footer = one("#footer-plain [data-slot=command-footer]");
		expect(footer.className).toContain("h-7");
		expect(footer.className).toContain("border-t");
		expect(text(footer)).toBe("↑↓Navigate ↵Insert EscClose");
		expect(all("#footer-plain [data-slot=kbd]").map(text)).toEqual([
			"↑↓",
			"↵",
			"Esc",
		]);
	});

	test("with nothing highlighted the verb slot reads [↓] Choose", async () => {
		await mountFixture("rows");
		expect(text(one("#footer-plain [data-hint=choose]"))).toBe("↓Choose");
	});

	test("the left slot truncates and every hint starts shown and unshrinkable", async () => {
		await mountFixture("rows", { emoji: ":party-parrot-extra-long-name:" });
		const left = one("#footer-left [data-slot=command-footer-left]");
		expect(text(left)).toBe(":party-parrot-extra-long-name:");
		expect(left.className).toContain("min-w-0");
		expect(left.className).toContain("truncate");
		for (const hint of all("#footer-left [data-hint]")) {
			expect(hint.className).toContain("shrink-0");
			expect(hint.className).not.toContain("hidden");
			expect(hint.hasAttribute("data-dropped")).toBe(false);
		}
	});
});

describe("MiddleText render contract", () => {
	test("keeps the extension, exposes the full name, no title", async () => {
		await mountFixture("rows");
		const middle = one("#middle [data-slot=middle-text]");
		const shown = middle.querySelector("[aria-hidden=true]")!.textContent!;
		expect([...shown].length).toBeLessThanOrEqual(20);
		expect(shown).toContain("…");
		expect(shown.endsWith(".avif")).toBe(true);
		expect(text(middle.querySelector(".sr-only"))).toBe(
			"IMG_20261018_123456789_final-v2.avif",
		);
		expect(middle.hasAttribute("data-cut")).toBe(true);
		expect(middle.getAttribute("tabindex")).toBe("-1");
		expect(middle.hasAttribute("title")).toBe(false);
	});

	test("short names are shown whole with no tooltip", async () => {
		await mountFixture("rows");
		const short = one("#middle-short [data-slot=middle-text]");
		expect(text(short)).toBe("cover.avif");
		expect(short.hasAttribute("data-cut")).toBe(false);
		expect(short.querySelector(".sr-only")).toBeNull();
	});
});
