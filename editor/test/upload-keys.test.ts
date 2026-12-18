import { afterEach, describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { schema } from "../src/mdx-doc/schema";
import { paragraph } from "./doc-fixture";

const { uploads, addPlaceholders } = await import("../src/plugins/upload");
const { setCardActions } = await import("../src/media/card-actions");

const cleanups: (() => void)[] = [];
afterEach(() => {
	for (const cleanup of cleanups.splice(0)) cleanup();
	document.body.replaceChildren();
});

type Card = { calls: string[]; removable: boolean; retryable: boolean };

const slot = (card: Card) => () => {
	const element = document.createElement("div");
	element.dataset.uploadSlot = `upload-${Math.random()}`;
	element.dataset.focusRegion = "uploads";
	element.innerHTML =
		'<div role="region" tabindex="0"><button tabindex="0">Cancel</button></div>';
	setCardActions(element, {
		remove: () => (card.calls.push("remove"), card.removable),
		retry: () => (card.calls.push("retry"), card.retryable),
	});
	return element;
};

const BOUNDARY = 5;

const mount = (count = 1) => {
	const doc = schema.nodes.doc.create(null, [
		paragraph("one"),
		paragraph("two"),
	]);
	const view = new EditorView(
		document.body.appendChild(document.createElement("div")),
		{
			state: EditorState.create({
				doc,
				selection: TextSelection.create(doc, 7),
				plugins: [uploads()],
			}),
		},
	);
	cleanups.push(() => view.destroy());
	const cards = Array.from({ length: count }, () => ({
		calls: [] as string[],
		removable: true,
		retryable: true,
	}));
	addPlaceholders(
		view,
		BOUNDARY,
		cards.map((card) => ({ dom: slot(card) })),
	);
	const regions = [...view.dom.querySelectorAll<HTMLElement>("[role=region]")];
	return { view, cards, regions };
};

const press = (target: Element, key: string) => {
	const event = new KeyboardEvent("keydown", {
		key,
		code: key,
		bubbles: true,
		cancelable: true,
	});
	target.dispatchEvent(event);
	return event;
};

const caret = (view: EditorView) => view.state.selection.head;

describe("upload-keys: a focused card (K6)", () => {
	test.each<[string, string[], number]>([
		["Backspace", ["remove"], 4],
		["Delete", ["remove"], 4],
		["Escape", [], 4],
		["ArrowUp", [], 4],
		["ArrowLeft", [], 4],
		["ArrowDown", [], 6],
		["ArrowRight", [], 6],
	])("%s → %p, caret at %d", (key, calls, at) => {
		const { view, cards, regions } = mount();
		regions[0].focus();
		const event = press(regions[0], key);
		expect(event.defaultPrevented).toBe(true);
		expect(cards[0].calls).toEqual(calls);
		expect(caret(view)).toBe(at);
		expect(document.activeElement).toBe(view.dom);
	});

	test("Enter retries a failed or stalled card and keeps focus on it", () => {
		const { cards, regions } = mount();
		regions[0].focus();
		expect(press(regions[0], "Enter").defaultPrevented).toBe(true);
		expect(cards[0].calls).toEqual(["retry"]);
		expect(document.activeElement).toBe(regions[0]);
	});

	test("Enter on a card that can't retry does nothing", () => {
		const { cards, regions } = mount();
		cards[0].retryable = false;
		regions[0].focus();
		expect(press(regions[0], "Enter").defaultPrevented).toBe(false);
		expect(document.activeElement).toBe(regions[0]);
	});

	test("Backspace on a card that can't be removed keeps focus", () => {
		const { cards, regions } = mount();
		cards[0].removable = false;
		regions[0].focus();
		expect(press(regions[0], "Backspace").defaultPrevented).toBe(false);
		expect(document.activeElement).toBe(regions[0]);
	});

	test("Esc never cancels and returns the caret where the card was entered from", () => {
		const { view, cards, regions } = mount();
		regions[0].focus();
		press(regions[0], "Escape");
		expect(cards[0].calls).toEqual([]);
		expect(caret(view)).toBe(4);
	});

	test("on a card's button only Esc is the card's; the button keeps its keys", () => {
		const { view, cards, regions } = mount();
		const button = regions[0].querySelector("button")!;
		button.focus();
		expect(press(button, "Backspace").defaultPrevented).toBe(false);
		expect(press(button, "Enter").defaultPrevented).toBe(false);
		expect(cards[0].calls).toEqual([]);
		expect(press(button, "Escape").defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(view.dom);
	});

	test("while a dialog or menu is open the card leaves every key to it", () => {
		const { cards, regions } = mount();
		const dialog = document.body.appendChild(document.createElement("div"));
		dialog.setAttribute("aria-modal", "true");
		const button = regions[0].querySelector("button")!;
		button.focus();
		expect(press(button, "Escape").defaultPrevented).toBe(false);
		regions[0].focus();
		expect(press(regions[0], "Backspace").defaultPrevented).toBe(false);
		expect(cards[0].calls).toEqual([]);
		expect(document.activeElement).toBe(regions[0]);
	});

	test("an open sheet that is a focus region leaves the card its keys", () => {
		const { view, cards, regions } = mount();
		const sheet = document.body.appendChild(document.createElement("div"));
		sheet.setAttribute("aria-modal", "true");
		sheet.dataset.focusRegion = "inspector";
		regions[0].focus();
		expect(press(regions[0], "Backspace").defaultPrevented).toBe(true);
		expect(cards[0].calls).toEqual(["remove"]);
		expect(caret(view)).toBe(4);
	});

	test("the arrows step between stacked cards before leaving them", () => {
		const { view, regions } = mount(2);
		regions[0].focus();
		press(regions[0], "ArrowDown");
		expect(document.activeElement).toBe(regions[1]);
		press(regions[1], "ArrowUp");
		expect(document.activeElement).toBe(regions[0]);
		press(regions[0], "ArrowUp");
		expect(caret(view)).toBe(4);
	});

	test("stepping between stacked cards keeps the side the stack was entered from", () => {
		const { view, cards, regions } = mount(2);
		regions[1].focus();
		press(regions[1], "ArrowUp");
		expect(document.activeElement).toBe(regions[0]);
		press(regions[0], "Backspace");
		expect(cards[0].calls).toEqual(["remove"]);
		expect(caret(view)).toBe(4);
	});

	test("cards are the Uploads focus region", () => {
		const { view } = mount();
		const slots = view.dom.querySelectorAll('[data-focus-region="uploads"]');
		expect(slots).toHaveLength(1);
	});
});
