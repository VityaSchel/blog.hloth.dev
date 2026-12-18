import { describe, expect, test } from "bun:test";
import "./dom";
import {
	CARRY_MS,
	carryPanel,
	focusTracker,
	takeCarry,
} from "../src/ui/inspector/inspector-carry";

const focusEvent = (
	type: "focusin" | "focusout",
	root: HTMLElement,
	target: HTMLElement,
	next: HTMLElement | null = null,
) => {
	const event = new FocusEvent(type, { relatedTarget: next });
	Object.defineProperty(event, "target", { value: target });
	Object.defineProperty(event, "currentTarget", { value: root });
	return event;
};

const panelWith = () => {
	const root = document.createElement("div");
	const field = document.createElement("textarea");
	field.id = "postkit-field-alt";
	const plain = document.createElement("button");
	root.append(field, plain);
	const outside = document.createElement("div");
	document.body.append(root, outside);
	return { root, field, plain, outside };
};

describe("the open panel survives a retarget (panels 9, a Display as conversion)", () => {
	test("a carry is taken once, within the window", () => {
		carryPanel(true, "postkit-field-alt", 1000);
		expect(takeCarry(1000 + CARRY_MS)).toEqual({
			at: 1000,
			expanded: true,
			field: "postkit-field-alt",
		});
		expect(takeCarry(1000 + CARRY_MS)).toBeNull();
	});

	test("a stale carry, from a close long ago, opens nothing", () => {
		carryPanel(true, null, 1000);
		expect(takeCarry(1000 + CARRY_MS + 1)).toBeNull();
	});

	test("the tracker remembers the focused field id, and forgets it when focus leaves", () => {
		const { root, field, plain, outside } = panelWith();
		let left = 0;
		const tracker = focusTracker(() => (left += 1));
		expect(tracker.field).toBeNull();
		tracker.focusin(focusEvent("focusin", root, field));
		expect(tracker.field).toBe("postkit-field-alt");
		tracker.focusout(focusEvent("focusout", root, field, plain));
		tracker.focusin(focusEvent("focusin", root, plain));
		expect(tracker.field).toBe("");
		expect(left).toBe(0);
		tracker.focusout(focusEvent("focusout", root, plain, outside));
		expect(tracker.field).toBeNull();
		expect(left).toBe(1);
	});

	test("a field removed under focus (no related target) keeps the memory", () => {
		const { root, field } = panelWith();
		const tracker = focusTracker(() => undefined);
		tracker.focusin(focusEvent("focusin", root, field));
		tracker.focusout(focusEvent("focusout", root, field, null));
		expect(tracker.field).toBe("postkit-field-alt");
	});

	test("Esc back to the block forgets the field, so the next click opens no sheet", () => {
		const { root, field } = panelWith();
		const tracker = focusTracker(() => undefined);
		tracker.focusin(focusEvent("focusin", root, field));
		tracker.forget();
		expect(tracker.field).toBeNull();
	});
});
