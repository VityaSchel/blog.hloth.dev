import { describe, expect, test } from "bun:test";
import { Fragment } from "prosemirror-model";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";

const FRONT = '---\ntitle: "x"\n---\n\n';

const duplicated = (markdown: string, index = 0) => {
	const baseline = createBaseline(`${FRONT}${markdown}\n`);
	const doc = docFromBaseline(baseline);
	const copy = doc.child(index).copy(doc.child(index).content);
	const children = Array.from({ length: doc.childCount }, (_, at) =>
		doc.child(at),
	);
	children.splice(index + 1, 0, copy);
	const file = serializeDoc(doc.copy(Fragment.fromArray(children)), baseline);
	return { file, parsed: docFromBaseline(createBaseline(file)) };
};

const lists = (doc: ReturnType<typeof docFromBaseline>) =>
	Array.from({ length: doc.childCount }, (_, at) => doc.child(at))
		.filter((node) => node.type.name === "list")
		.map((node) => `${node.attrs.ordered ? "ol" : "ul"}:${node.childCount}`);

describe("adjacent lists stay separate on save", () => {
	test("a duplicated numbered list switches its delimiter", () => {
		const { file, parsed } = duplicated("1. Fruit\n   - Apple\n2. Dairy");
		expect(file).toContain("2. Dairy\n\n1) Fruit\n   - Apple\n2) Dairy");
		expect(lists(parsed)).toEqual(["ol:2", "ol:2"]);
	});

	test("a duplicated bullet list switches its bullet", () => {
		const { file, parsed } = duplicated("- a\n- b");
		expect(file).toContain("- a\n- b\n\n* a\n* b");
		expect(lists(parsed)).toEqual(["ul:2", "ul:2"]);
	});

	test("lists of different kinds keep their markers", () => {
		const baseline = createBaseline(`${FRONT}- a\n\n1. b\n`);
		const doc = docFromBaseline(baseline);
		expect(serializeDoc(doc, baseline)).toBe(`${FRONT}- a\n\n1. b\n`);
	});

	test("lists inside a component slot stay separate", () => {
		const inner = `<Callout icon="smarty">\n\t- a\n\t- b\n\n\t* a\n\t* b\n</Callout>`;
		const baseline = createBaseline(`${FRONT}${inner}\n`);
		const doc = docFromBaseline(baseline);
		const slot = doc.child(0);
		expect(slot.childCount).toBe(2);
		const copy = slot.copy(
			Fragment.fromArray([slot.child(0), slot.child(0), slot.child(1)]),
		);
		const file = serializeDoc(doc.copy(Fragment.from(copy)), baseline);
		const reparsed = docFromBaseline(createBaseline(file)).child(0);
		expect(reparsed.childCount).toBe(3);
	});
});
