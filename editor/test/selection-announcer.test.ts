import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, TextSelection } from "prosemirror-state";
import { BlockSelection } from "../src/plugins/block-selection";
import { rangeBetween } from "../src/plugins/block-selection-range";
import {
	ANNOUNCE_DELAY,
	announcer,
	deletedMessage,
	selectionMessage,
	type AnnounceClock,
} from "../src/chrome/selection-announcer";
import { docOf, textPos } from "./doc-fixture";

const SOURCE =
	'## Title\n\nAlpha.\n\nBeta.\n\n- one\n- two\n\n<Image src="x.avif" alt="">\n\tCaption\n</Image>';

const selected = (first: string, last = first) => {
	const doc = docOf(SOURCE);
	const range = rangeBetween(doc, textPos(doc, first), textPos(doc, last))!;
	return BlockSelection.create(doc, range);
};

const fakeClock = () => {
	let now = 0;
	const timers = new Map<number, { at: number; run: () => void }>();
	let next = 0;
	const clock: AnnounceClock = {
		set: (run, ms) => {
			timers.set(++next, { at: now + ms, run });
			return next;
		},
		clear: (handle) => timers.delete(handle as number),
	};
	const tick = (ms: number) => {
		now += ms;
		for (const [id, timer] of [...timers])
			if (timer.at <= now) {
				timers.delete(id);
				timer.run();
			}
	};
	return { clock, tick };
};

describe("selection announcer messages", () => {
	test("one block names its kind", () => {
		expect(selectionMessage(selected("Title"))).toBe("Heading 2 selected");
		expect(selectionMessage(selected("Alpha"))).toBe("Paragraph selected");
		expect(selectionMessage(selected("two"))).toBe("List item selected");
		expect(selectionMessage(selected("Caption"))).toBe("Image selected");
	});

	test("a range counts its blocks", () => {
		expect(selectionMessage(selected("Title", "Beta"))).toBe(
			"3 blocks selected",
		);
	});

	test("a caret announces nothing", () => {
		const doc = docOf(SOURCE);
		const caret = TextSelection.create(doc, textPos(doc, "Alpha"));
		expect(
			selectionMessage(EditorState.create({ doc, selection: caret }).selection),
		).toBeNull();
	});

	test("deletion reads as an announcement", () => {
		expect(deletedMessage(3)).toBe("Deleted 3 blocks");
		expect(deletedMessage(1)).toBe("Deleted 1 block");
	});
});

describe("selection announcer debounce", () => {
	test(`repeats within ${ANNOUNCE_DELAY} ms say only the last message`, () => {
		const { clock, tick } = fakeClock();
		const said: string[] = [];
		const live = announcer((text) => said.push(text), clock);
		live.push("2 blocks selected");
		tick(100);
		live.push("3 blocks selected");
		tick(ANNOUNCE_DELAY - 1);
		expect(said).toEqual([]);
		tick(1);
		expect(said).toEqual(["3 blocks selected"]);
	});

	test("a deletion speaks at once and drops the pending count", () => {
		const { clock, tick } = fakeClock();
		const said: string[] = [];
		const live = announcer((text) => said.push(text), clock);
		live.push("3 blocks selected");
		live.now("Deleted 3 blocks");
		tick(ANNOUNCE_DELAY * 2);
		expect(said).toEqual(["Deleted 3 blocks"]);
	});
});
