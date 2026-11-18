import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { CommandEntry } from "../src/commands/types";
import {
	all,
	flush,
	mountFixture,
	one,
	text,
	useMount,
} from "./primitives-mount";

useMount();

let ariaKeyshortcuts: typeof import("../src/ui/primitives/shortcut").ariaKeyshortcuts;
let registry: CommandEntry[];
let added: CommandEntry[] = [];

beforeAll(async () => {
	({ ariaKeyshortcuts } = await import("../src/ui/primitives/shortcut"));
	({ registry } = await import("../src/commands/registry"));
	const icon = (await import("./icon-fixture.svelte")).default;
	const entry = (id: string, label: string, keys: string): CommandEntry => ({
		id: `test.${id}`,
		label,
		keys: [keys],
		icon: icon as CommandEntry["icon"],
		when: ["text"],
		group: "Formatting",
	});
	added = [
		entry("bold", "Bold", "Mod-b"),
		entry("italic", "Italic", "Mod-i"),
		entry("strike", "Strikethrough", "Mod-Shift-x"),
	];
	registry.push(...added);
});

afterAll(() => {
	for (const entry of added) registry.splice(registry.indexOf(entry), 1);
});

const setup = async () => {
	const clicks: string[] = [];
	const props = await mountFixture("tooltip", { clicks });
	return { clicks, props };
};

const press = (element: HTMLElement, key: string) =>
	element.dispatchEvent(
		new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
	);

describe("HintTooltip render contract", () => {
	test("names the trigger and exposes chords and the hint", async () => {
		await setup();
		const grip = one("#grip");
		expect(grip.getAttribute("aria-label")).toBe("Drag to move");
		expect(grip.getAttribute("aria-keyshortcuts")).toBe(
			ariaKeyshortcuts("mark.bold") ?? null,
		);
		const described = grip.getAttribute("aria-describedby")!;
		expect(text(document.getElementById(described))).toBe("Click to select");
		expect(grip.hasAttribute("title")).toBe(false);
	}, 30_000);

	test("open: label, one Kbd, hint line; content is visual only", async () => {
		await setup();
		one("#grip").dispatchEvent(new FocusEvent("focus"));
		await flush();
		const content = one("[data-hint-tooltip]");
		expect(content.getAttribute("data-slot")).toBe("tooltip-content");
		expect(content.getAttribute("aria-hidden")).toBe("true");
		expect(all("[data-hint-tooltip] [data-slot=kbd]")).toHaveLength(1);
		expect(text(one("[data-slot=hint-detail]"))).toBe("Click to select");
		expect(content.className).toContain("max-w-60");
		expect(content.className).toContain("px-2");
		expect(content.className).toContain("py-1");
		expect(content.className).toContain("z-(--postkit-z-tooltip)");
	});

	test("never consumes Escape and closes on any key", async () => {
		await setup();
		const grip = one("#grip");
		grip.dispatchEvent(new FocusEvent("focus"));
		await flush();
		expect(all("[data-hint-tooltip]")).toHaveLength(1);
		const escape = new KeyboardEvent("keydown", {
			key: "Escape",
			bubbles: true,
			cancelable: true,
		});
		grip.dispatchEvent(escape);
		await flush();
		expect(escape.defaultPrevented).toBe(false);
		expect(all("[data-hint-tooltip][data-state=delayed-open]")).toEqual([]);
		grip.dispatchEvent(new FocusEvent("focus"));
		await flush();
		press(grip, "b");
		await flush();
		expect(all("[data-hint-tooltip][data-state=delayed-open]")).toEqual([]);
	});
});

describe("ToolButton render contract", () => {
	test("a command button takes label, icon and keys from the registry", async () => {
		const { clicks } = await setup();
		const bold = one("#bold");
		expect(bold.tagName).toBe("BUTTON");
		expect(bold.getAttribute("aria-label")).toBe("Bold");
		expect(bold.getAttribute("aria-keyshortcuts")).toBe(
			ariaKeyshortcuts("test.bold") ?? null,
		);
		expect(bold.querySelector("svg[data-icon=fixture]")).not.toBeNull();
		expect(bold.className).toContain("size-8");
		expect(bold.className).toContain("focus-ring");
		bold.click();
		expect(clicks).toEqual(["bold"]);
	});

	test("pressed renders a toggle with aria-pressed", async () => {
		const { clicks } = await setup();
		const italic = one("#italic");
		expect(italic.getAttribute("data-slot")).toBe("tool-button");
		expect(italic.getAttribute("aria-pressed")).toBe("false");
		italic.click();
		await flush();
		expect(clicks).toEqual(["italic true"]);
		expect(one("#italic").getAttribute("aria-pressed")).toBe("true");
	});

	test("a disabled reason keeps it focusable and swallows activation", async () => {
		const { clicks } = await setup();
		const code = one("#code");
		expect(code.hasAttribute("disabled")).toBe(false);
		expect(code.getAttribute("aria-disabled")).toBe("true");
		expect(code.className).toContain("size-6");
		expect(code.className).toContain("aria-disabled:opacity-50");
		const described = code.getAttribute("aria-describedby")!;
		expect(text(document.getElementById(described))).toBe(
			"Not available in a code block",
		);
		code.click();
		expect(clicks).toEqual([]);
	});

	test("inside a toolbar it is a roving toolbar button", async () => {
		const { clicks } = await setup();
		const strike = one("#strike");
		expect(strike.hasAttribute("data-toolbar-button")).toBe(true);
		expect(strike.getAttribute("aria-label")).toBe("Strikethrough");
		expect(strike.getAttribute("aria-pressed")).toBe("false");
		expect(strike.getAttribute("data-state")).toBe("off");
		strike.click();
		expect(clicks).toEqual(["strike true"]);
	});
});
