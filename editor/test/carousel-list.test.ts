import { describe, expect, test } from "bun:test";
import { NodeSelection } from "prosemirror-state";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { carouselAt, itemPositions, selectedItem } from "../src/media/carousel";
import {
	countText,
	itemRows,
	itemTitle,
	missingAlt,
	moveAt,
	nextMissing,
	removeAt,
	rowLabel,
	selectItem,
	stepSelected,
} from "../src/ui/content/carousel-list";
import {
	dropIndex,
	gridAction,
	reorderTarget,
} from "../src/ui/content/carousel-grid";
import { alts, body, carouselPos, load } from "./carousel-fixture";

const MIXED =
	'<Carousel>\n\t<Image src={one} alt="A cat asleep" />\n\t<Image src={one} alt="" />\n\t<Video src={one} />\n</Carousel>\n';

const setup = (source = MIXED) => {
	const { state, baseline } = load(source);
	return {
		state,
		baseline,
		carousel: carouselAt(state.doc, carouselPos(state))!,
	};
};

const key = (keyName: string, mods: Partial<KeyboardEvent> = {}) => ({
	key: keyName,
	code: keyName.length === 1 ? `Key${keyName.toUpperCase()}` : keyName,
	metaKey: false,
	ctrlKey: false,
	altKey: false,
	shiftKey: false,
	...mods,
});

describe("carousel list model", () => {
	test("rows name, kind and alt every item in order", () => {
		const { carousel } = setup();
		const rows = itemRows(carousel, (_pos, src) =>
			src ? `${src}.avif` : null,
		);
		expect(rows.map((row) => [row.index, row.kind, row.name, row.alt])).toEqual(
			[
				[0, "image", "one.avif", "A cat asleep"],
				[1, "image", "one.avif", ""],
				[2, "video", "one.avif", ""],
			],
		);
		expect(rows.map((row) => row.pos)).toEqual(itemPositions(carousel));
	});

	test("the count says how many items lack alt, and only then", () => {
		const { carousel } = setup();
		const rows = itemRows(carousel);
		expect(missingAlt(rows)).toBe(2);
		expect(countText(rows)).toBe("3 items · 2 without alt");
		expect(countText(rows.slice(0, 1))).toBe("1 item");
	});

	test("next missing alt wraps past the end and is null when all have alt", () => {
		const rows = itemRows(setup().carousel);
		expect(nextMissing(rows)).toBe(1);
		expect(nextMissing(rows, 1)).toBe(2);
		expect(nextMissing(rows, 2)).toBe(1);
		expect(nextMissing(rows.slice(0, 1))).toBeNull();
	});

	test("titles and row labels say Item n of N and the alt", () => {
		const rows = itemRows(setup().carousel, () => "IMG_4512.avif");
		expect(itemTitle(1, 3)).toBe("Item 2 of 3");
		expect(rowLabel(rows[0], 3)).toBe(
			"IMG_4512.avif, item 1 of 3, alt: A cat asleep",
		);
		expect(rowLabel(rows[1], 3)).toBe(
			"IMG_4512.avif, item 2 of 3, no alt text",
		);
	});

	test("moving a row moves its item, and the ends are bounds", () => {
		const { state, carousel } = setup();
		const moved = state.apply(moveAt(state, carousel, 0, 1)!);
		expect(alts(moved)).toEqual(["", "A cat asleep", undefined]);
		expect(moveAt(state, carousel, 0, -1)).toBeNull();
		expect(moveAt(state, carousel, 2, 1)).toBeNull();
		expect(moved.doc.check()).toBeUndefined();
	});

	test("removing an item keeps the others; removing the only item deletes the carousel", () => {
		const { state, baseline, carousel } = setup();
		const fewer = state.apply(removeAt(state, carousel, 1));
		expect(alts(fewer)).toEqual(["A cat asleep", undefined]);
		const single = setup(
			'<Carousel>\n\t<Image src={one} alt="a" />\n</Carousel>\n',
		);
		const gone = single.state.apply(removeAt(single.state, single.carousel, 0));
		expect(carouselPos(gone)).toBe(-1);
		expect(body(gone, single.baseline)).not.toContain("Carousel");
		expect(gone.doc.check()).toBeUndefined();
		expect(serializeDoc(fewer.doc, baseline)).toContain(
			'<Image src={one} alt="A cat asleep" />\n\t<Video src={one} />',
		);
	});

	test("stepping the selection stops at the first and last item", () => {
		const { state, carousel } = setup();
		const first = state.apply(selectItem(state, carousel, 0)!);
		expect(stepSelected(first, -1)?.tr).toBeNull();
		const second = first.apply(stepSelected(first, 1)!.tr!);
		expect(selectedItem(second)?.index).toBe(1);
		const last = state.apply(selectItem(state, carousel, 2)!);
		expect(stepSelected(last, 1)?.tr).toBeNull();
		const plain = state.apply(
			state.tr.setSelection(NodeSelection.create(state.doc, carousel.pos)),
		);
		expect(stepSelected(plain, 1)).toBeNull();
	});
});

describe("carousel items grid keys", () => {
	test("arrows move between rows and cells, clamped", () => {
		expect(gridAction(key("ArrowDown"), 0, 0, 3, "mac")).toEqual({
			kind: "focus",
			row: 1,
			cell: 0,
		});
		expect(gridAction(key("ArrowUp"), 0, 1, 3, "mac")).toEqual({
			kind: "focus",
			row: 0,
			cell: 1,
		});
		expect(gridAction(key("ArrowRight"), 2, 0, 3, "mac")).toMatchObject({
			cell: 1,
		});
		expect(gridAction(key("End"), 0, 0, 3, "mac")).toMatchObject({ row: 2 });
	});

	test("⇧⌘↑/↓ move, ⌫ and ⌦ remove, ⌘/ opens the row menu", () => {
		const up = key("ArrowUp", { shiftKey: true, metaKey: true });
		const down = key("ArrowDown", { shiftKey: true, metaKey: true });
		expect(gridAction(up, 1, 0, 3, "mac")).toEqual({ kind: "move", delta: -1 });
		expect(gridAction(down, 1, 0, 3, "mac")).toEqual({
			kind: "move",
			delta: 1,
		});
		expect(gridAction(key("Backspace"), 1, 0, 3, "mac")).toEqual({
			kind: "remove",
		});
		expect(gridAction(key("Delete"), 1, 0, 3, "mac")).toEqual({
			kind: "remove",
		});
		const menu = { ...key("/", { metaKey: true }), code: "Slash" };
		expect(gridAction(menu, 1, 0, 3, "mac")).toEqual({ kind: "menu" });
		expect(gridAction(key("a"), 1, 0, 3, "mac")).toBeNull();
	});

	test("a drop between rows lands at the nearest gap", () => {
		expect(dropIndex([0, 44, 88], 132, 10)).toBe(0);
		expect(dropIndex([0, 44, 88], 132, 30)).toBe(1);
		expect(dropIndex([0, 44, 88], 132, 120)).toBe(3);
		expect(reorderTarget(2, 0)).toBe(0);
		expect(reorderTarget(0, 3)).toBe(2);
	});
});
