import { describe, expect, test } from "bun:test";
import {
	EditorState,
	NodeSelection,
	type Transaction,
} from "prosemirror-state";
import { structuralKeys } from "../src/plugins/keys";
import { entryById, keymapFor } from "../src/commands/registry";
import { carouselAt, itemPositions, selectedItem } from "../src/media/carousel";
import { UPLOAD_META } from "../src/save/transport";
import { ADOPT_META } from "../src/save/adopt";
import { placeCarousel } from "../src/media/place";
import {
	createdCarousel,
	splitOfferKey,
	splitOfferSpec,
	SPLIT_OFFER_MS,
	TYPING_QUIET_MS,
} from "../src/nodeviews/split-offer";
import { Plugin } from "prosemirror-state";
import { THREE, alts, carouselPos, load, result } from "./carousel-fixture";

const onItem = (index: number) => {
	const { state } = load(`${THREE}\nAfter the carousel.\n`);
	const carousel = carouselAt(state.doc, carouselPos(state))!;
	const at = itemPositions(carousel)[index];
	return state.apply(
		state.tr.setSelection(NodeSelection.create(state.doc, at)),
	);
};

const press = (state: EditorState, chord: string) => {
	let next = state;
	const handled = structuralKeys[chord](state, (tr: Transaction) => {
		next = state.apply(tr);
	});
	return { handled, next };
};

describe("carousel item keys (content §6, K32)", () => {
	test("the registry holds the carousel and component ids in their scopes", () => {
		for (const id of [
			"carousel.prev",
			"carousel.next",
			"carousel.moveLeft",
			"carousel.moveRight",
			"carousel.removeItem",
			"carousel.selectParent",
		])
			expect(entryById(id)?.when).toEqual(["carousel-item"]);
		for (const id of ["carousel.rowUp", "carousel.rowMenu", "carousel.nextAlt"])
			expect(entryById(id)?.when).toEqual(["carousel-list"]);
		expect(entryById("component.leave")?.keys).toEqual(["Escape"]);
		expect(entryById("component.typeAfter")?.when).toEqual(["component"]);
		expect(Object.keys(keymapFor("carousel-item", "mac"))).toContain(
			"Shift-Mod-ArrowLeft",
		);
	});

	test("← and → step between items and stop at the ends", () => {
		const first = onItem(0);
		expect(press(first, "ArrowLeft")).toMatchObject({
			handled: true,
			next: first,
		});
		const second = press(first, "ArrowRight").next;
		expect(selectedItem(second)?.index).toBe(1);
		const last = onItem(2);
		expect(press(last, "ArrowRight")).toMatchObject({
			handled: true,
			next: last,
		});
	});

	test("⇧⌘← and ⇧⌘→ move the item and keep it selected", () => {
		const moved = press(onItem(0), "Shift-Mod-ArrowRight").next;
		expect(alts(moved)).toEqual(["b", "a", "c"]);
		expect(selectedItem(moved)?.index).toBe(1);
		const back = press(moved, "Shift-Mod-ArrowLeft").next;
		expect(alts(back)).toEqual(["a", "b", "c"]);
		const edge = onItem(0);
		expect(press(edge, "Shift-Mod-ArrowLeft").next).toBe(edge);
	});

	test("⌫ removes an item; Esc selects the carousel, then returns to typing", () => {
		expect(alts(press(onItem(1), "Backspace").next)).toEqual(["a", "c"]);
		const parent = press(onItem(1), "Escape").next;
		expect(parent.selection).toBeInstanceOf(NodeSelection);
		expect((parent.selection as NodeSelection).node.type.name).toBe("carousel");
		const typing = press(parent, "Escape").next;
		expect(typing.selection.empty).toBe(true);
	});

	test("arrows off a carousel item are not taken in plain text", () => {
		const { state } = load(`Text\n\n${THREE}`);
		expect(structuralKeys.ArrowLeft(state)).toBe(false);
	});
});

describe("split offer after a multi-file upload (Q8)", () => {
	const pluginState = (now: () => number) => {
		const { state } = load("Gap paragraph.\n");
		return EditorState.create({
			doc: state.doc,
			plugins: [new Plugin(splitOfferSpec(now, () => undefined))],
		});
	};
	const uploaded = (state: EditorState, files = 2) => {
		const results = Array.from({ length: files }, () => result);
		const { tr } = placeCarousel(state, state.doc.content.size, results);
		return tr.setMeta(UPLOAD_META, "abc.avif");
	};

	test("a new carousel of 2+ items is selected and offered", () => {
		let clock = 10_000;
		const state = pluginState(() => clock);
		const { state: next } = state.applyTransaction(uploaded(state));
		const at = splitOfferKey.getState(next)?.pos;
		expect(typeof at).toBe("number");
		expect((next.selection as NodeSelection).node.type.name).toBe("carousel");
		expect(createdCarousel(uploaded(state, 1))).toBeNull();
		const filled = next.tr
			.replaceWith(
				at!,
				at! + next.doc.nodeAt(at!)!.nodeSize,
				next.doc.nodeAt(at!)!,
			)
			.setMeta(UPLOAD_META, "abc.avif");
		expect(
			createdCarousel(filled),
			"a refilled carousel is not new",
		).toBeNull();
		clock += 1;
	});

	test("no offer while the author typed in the last 1.5 s, or without the upload meta", () => {
		let clock = 10_000;
		const state = pluginState(() => clock);
		const typed = state.apply(state.tr.insertText("x", 1));
		clock += TYPING_QUIET_MS - 1;
		const { state: next } = typed.applyTransaction(uploaded(typed));
		expect(splitOfferKey.getState(next)?.pos).toBeNull();
		const plain = placeCarousel(state, state.doc.content.size, [
			result,
			result,
		]).tr;
		expect(createdCarousel(plain)).toBeNull();
	});

	test("render adoption keeps the offer for its 8 s; an authored edit ends it", () => {
		let clock = 10_000;
		const state = pluginState(() => clock);
		const offered = state.applyTransaction(uploaded(state)).state;
		const adopted = offered.apply(
			offered.tr.insertText("x", 1).setMeta(ADOPT_META, true),
		);
		expect(splitOfferKey.getState(adopted)).toMatchObject({ fresh: true });
		expect(splitOfferKey.getState(adopted)?.pos).toBe(
			(splitOfferKey.getState(offered)?.pos ?? 0) + 1,
		);
		const typed = adopted.apply(adopted.tr.insertText("y", 1));
		expect(splitOfferKey.getState(typed)?.pos).toBeNull();
		clock += SPLIT_OFFER_MS;
		const late = offered.apply(
			offered.tr.insertText("x", 1).setMeta(ADOPT_META, true),
		);
		expect(splitOfferKey.getState(late)?.pos).toBeNull();
	});
});
