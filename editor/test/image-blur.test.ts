import { describe, expect, test } from "bun:test";
import { EditorState, type Transaction } from "prosemirror-state";
import { history, redo, undo } from "prosemirror-history";
import type { Node as PmNode } from "prosemirror-model";
import { componentSpec } from "blog.hloth.dev-shared/src/component-specs";
import { fieldCopy } from "../src/ui/inspector/fields/field-copy";
import {
	fieldConsequences,
	type FieldChange,
} from "../src/ui/field-consequences";
import { fallbackFor, isOn } from "../src/ui/inspector/inspector-values";
import { jsxAttributes, withAttribute } from "../src/mdx-doc/attributes";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { loaded, run } from "./doc-fixture";

const spec = componentSpec("Image")!;
const blur = () => {
	const prop = spec.props.find((entry) => entry.name === "blur");
	if (!prop) throw new Error("the Image spec has no blur prop");
	return prop;
};

const file = (body: string) =>
	`import a from "./a.avif";\n\nOne.\n\n${body}\n\nTwo.\n`;

const imagePos = (doc: PmNode, index: number) => {
	const found: number[] = [];
	doc.descendants((node, pos) => {
		if (node.type.name === "image") found.push(pos);
	});
	return found[index]!;
};

const flip = (state: EditorState, pos: number): Transaction => {
	const node = state.doc.nodeAt(pos)!;
	const attributes = jsxAttributes(node);
	const prop = blur();
	const next = !isOn(attributes, spec.props, prop.name);
	const input =
		next === fallbackFor(attributes, spec.props, prop)
			? null
			: next
				? ({ kind: "boolean" } as const)
				: ({ kind: "expression", value: "false" } as const);
	const own: FieldChange = [prop.name, input];
	let changed = attributes;
	for (const [name, value] of [own, ...fieldConsequences(spec.props)(own)])
		changed = withAttribute(changed, name, value);
	return state.tr.setNodeMarkup(pos, undefined, {
		...node.attrs,
		attributes: changed,
	});
};

const toggle = (source: string, index = 0) => {
	const { baseline, doc } = loaded(source);
	const state = EditorState.create({ doc, plugins: [history()] });
	const on = state.apply(flip(state, imagePos(doc, index)));
	return {
		on: serializeDoc(on.doc, baseline),
		off: serializeDoc(
			on.apply(flip(on, imagePos(on.doc, index))).doc,
			baseline,
		),
		undone: serializeDoc(run(on, undo).doc, baseline),
		redone: serializeDoc(run(run(on, undo), redo).doc, baseline),
	};
};

describe("the Image spec has a Blur until clicked switch", () => {
	test("blur is a plain boolean after the padded background pair", () => {
		expect(blur()).toEqual({
			kind: "boolean",
			name: "blur",
			label: "Blur until clicked",
		});
		expect(spec.props.map((prop) => prop.name)).toEqual([
			"src",
			"alt",
			"background",
			"forceAlt",
			"blur",
			"original",
		]);
	});

	test("the switch says what readers see", () => {
		expect(fieldCopy("Image", blur())).toEqual({
			label: "Blur until clicked",
			description: "Blurred on the page until a reader clicks it.",
		});
	});

	test("blur neither turns on nor clears the padded background", () => {
		const consequences = fieldConsequences(spec.props);
		expect(consequences(["blur", { kind: "boolean" }])).toEqual([]);
		expect(consequences(["blur", null])).toEqual([]);
		expect(consequences(["background", null])).toEqual([["forceAlt", null]]);
	});
});

describe("the switch writes a bare blur in the house order", () => {
	const cases: [string, string, string, number][] = [
		[
			"one line",
			'<Image src={a} alt="x" />',
			'<Image src={a} alt="x" blur />',

			0,
		],
		[
			"one attribute per line",
			"<Image\n\tsrc={a}\n\talt='q \"x\" y'\n/>",
			"<Image\n\tsrc={a}\n\talt='q \"x\" y'\n\tblur\n/>",

			0,
		],
		[
			"captioned",
			'<Image src={a} alt="x">\n\tCaption\n</Image>',
			'<Image src={a} alt="x" blur>\n\tCaption\n</Image>',

			0,
		],
		[
			"padded with the alt shown",
			'<Image src={a} alt="x" background forceAlt />',
			'<Image src={a} alt="x" background forceAlt blur />',

			0,
		],
		[
			"a gallery item",
			'<Gallery caption="Two">\n\t<Image alt="First" src={a} />\n\t<Image alt="Second" src={a} />\n</Gallery>',
			'<Gallery caption="Two">\n\t<Image alt="First" src={a} />\n\t<Image alt="Second" src={a} blur />\n</Gallery>',
			1,
		],
		[
			"a carousel item",
			'<Carousel>\n\t<Image\n\t\tsrc={a}\n\t\talt="First"\n\t/>\n</Carousel>',
			'<Carousel>\n\t<Image\n\t\tsrc={a}\n\t\talt="First"\n\t\tblur\n\t/>\n</Carousel>',

			0,
		],
	];

	test.each(cases)("%s: on, off, undo and redo", (_, body, expected, index) => {
		const bytes = toggle(file(body), index);
		expect(bytes.on).toBe(file(expected));
		expect(bytes.off).toBe(file(body));
		expect(bytes.undone).toBe(file(body));
		expect(bytes.redone).toBe(file(expected));
	});

	test("off removes an author-written blur and changes nothing else", () => {
		const bytes = toggle(file('<Image src={a} blur alt="x" />'));
		expect(bytes.on).toBe(file('<Image src={a} alt="x" />'));
	});
});
