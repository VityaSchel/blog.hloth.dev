import { describe, expect, test } from "bun:test";
import type { EditorState, Transaction } from "prosemirror-state";
import { dropItemsBetween, moveItemsInto } from "../src/media/item-transfer";
import type { Placement } from "../src/chrome/drop-rules";
import {
	albums,
	POST,
	roundTrip,
	session,
	topIndex,
} from "./album-items-fixture";

const lines = (...rows: string[]) => rows.join("\n");

const HEAD = lines(
	'import one from "./one.avif";',
	'import two from "./two.avif";',
	'import three from "./three.avif";',
	"",
	"Intro.",
	"",
);
const TRIP_ONE = '\t<Image src={one} alt="one" />';
const TRIP_TWO = lines(
	"\t<Image",
	"\t\tsrc={two}",
	'\t\talt="two"',
	"\t\tblur",
	"\t>",
	"\t\tSecond *caption*",
	"\t</Image>",
);
const TRIP_THREE = "\t<Image src={three} alt='three' />";
const GALLERY = lines(
	"<Gallery>",
	'\t<Image src={one} alt="g1" />',
	'\t<Image src={two} alt="g2" />',
	"</Gallery>",
);
const TAIL = lines("", "Outro.", "");

const trip = (...items: string[]) =>
	lines('<Carousel caption="Trip">', ...items, "</Carousel>");
const fresh = (...items: string[]) =>
	lines("<Carousel>", ...items, "</Carousel>");

type Run = (state: EditorState) => Transaction | null;

const check = (run: Run, expected: string) => {
	const { state, baseline } = session(POST);
	const tr = run(state);
	expect(tr).not.toBeNull();
	const result = roundTrip(state.apply(tr!), baseline);
	expect(result.after).toBe(expected);
	expect(result.quick, "one ⌘Z restores the bytes").toBe(POST);
	expect(result.late, "⌘Z after a save restores the bytes").toBe(POST);
	expect(result.again, "⇧⌘Z replays the change").toBe(expected);
};

const { doc } = session(POST);
const [carousel, gallery] = albums(doc);
const picked = (...indices: number[]) => ({ album: carousel!, indices });
const gap = (after: string): Placement => ({
	kind: "sibling",
	parent: null,
	index: topIndex(doc, after) + 1,
});

describe("dragging album items out keeps every other byte", () => {
	test("one item dropped above its carousel becomes a one-item carousel there", () =>
		check(
			(state) => dropItemsBetween(state, picked(1), gap("Intro.")),
			lines(
				HEAD,
				fresh(TRIP_TWO),
				"",
				trip(TRIP_ONE, TRIP_THREE),
				"",
				"Middle.",
				"",
				GALLERY,
				TAIL,
			),
		));

	test("the first and last items dropped at the end make one carousel in order", () =>
		check(
			(state) => dropItemsBetween(state, picked(2, 0), gap("Outro.")),
			lines(
				HEAD,
				trip(TRIP_TWO),
				"",
				"Middle.",
				"",
				GALLERY,
				"",
				"Outro.",
				"",
				fresh(TRIP_ONE, TRIP_THREE),
				"",
			),
		));

	test("every item dropped elsewhere moves them and removes the emptied carousel", () =>
		check(
			(state) => dropItemsBetween(state, picked(0, 1, 2), gap("Middle.")),
			lines(
				HEAD,
				"Middle.",
				"",
				fresh(TRIP_ONE, TRIP_TWO, TRIP_THREE),
				"",
				GALLERY,
				TAIL,
			),
		));

	test("every item dropped next to its own carousel changes nothing", () => {
		const { state } = session(POST);
		expect(dropItemsBetween(state, picked(0, 1, 2), gap("Intro."))).toBeNull();
	});
});

describe("dropping album items onto another album", () => {
	test("one item lands in the gallery at the drop position", () =>
		check(
			(state) => moveItemsInto(state, picked(1), gallery!, 1),
			lines(
				HEAD,
				trip(TRIP_ONE, TRIP_THREE),
				"",
				"Middle.",
				"",
				"<Gallery>",
				'\t<Image src={one} alt="g1" />',
				TRIP_TWO,
				'\t<Image src={two} alt="g2" />',
				"</Gallery>",
				TAIL,
			),
		));

	test("every item moved into the gallery empties and removes the carousel", () =>
		check(
			(state) => moveItemsInto(state, picked(0, 1, 2), gallery!, 0),
			lines(
				HEAD,
				"Middle.",
				"",
				"<Gallery>",
				TRIP_ONE,
				TRIP_TWO,
				TRIP_THREE,
				'\t<Image src={one} alt="g1" />',
				'\t<Image src={two} alt="g2" />',
				"</Gallery>",
				TAIL,
			),
		));

	test("several items dropped later in their own carousel keep their order", () =>
		check(
			(state) => moveItemsInto(state, picked(0, 1), carousel!, 3),
			lines(
				HEAD,
				trip(TRIP_THREE, TRIP_ONE, TRIP_TWO),
				"",
				"Middle.",
				"",
				GALLERY,
				TAIL,
			),
		));

	test("a drop back where the items already are changes nothing", () => {
		const { state } = session(POST);
		expect(moveItemsInto(state, picked(1), carousel!, 1)).toBeNull();
		expect(moveItemsInto(state, picked(1), carousel!, 2)).toBeNull();
		expect(moveItemsInto(state, picked(0, 1), carousel!, 0)).toBeNull();
	});
});
