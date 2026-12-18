import { describe, expect, test } from "bun:test";
import { closeHistory, history, undo } from "prosemirror-history";
import { EditorState } from "prosemirror-state";
import {
	convertImageForm,
	type ImageForm,
} from "../src/chrome/image-conversions";
import { withSide, withTilt, type ImageSide } from "../src/chrome/image-side";
import { jsxAttributes, type JsxAttribute } from "../src/mdx-doc/attributes";
import { serializeDoc } from "../src/mdx-doc/serialize";
import { byName, find, loaded, run } from "./doc-fixture";

const fileOf = (body: string) =>
	`import img from "./a.avif";\n\nIntro\n\n${body}\n\nOutro\n`;

const IMAGE = '<Image src={img} alt="A cat" />';
const LONG =
	'<Image\n\tsrc={img}\n\talt="A long description of a cat"\n>\n\tCaption\n</Image>';

const start = (body: string) => {
	const { baseline, doc } = loaded(fileOf(body));
	const state = EditorState.create({ doc, plugins: [history()] });
	return { baseline, state, pos: find(doc, byName("image")) };
};

const edited =
	(pos: number, edit: (attributes: JsxAttribute[]) => JsxAttribute[]) =>
	(state: EditorState, dispatch?: (tr: EditorState["tr"]) => void) => {
		const node = state.doc.nodeAt(pos)!;
		const attributes = edit(jsxAttributes(node));
		dispatch?.(
			closeHistory(state.tr).setNodeMarkup(pos, undefined, {
				...node.attrs,
				attributes,
			}),
		);
		return true;
	};

const place = (pos: number, side: ImageSide | null) =>
	edited(pos, (attributes) => withSide(attributes, side));

const tilt = (pos: number, value: number | null) =>
	edited(pos, (attributes) => withTilt(attributes, value));

describe("Position writes side and rotate bytes", () => {
	test("right, left and back to the text, each undone by one ⌘Z", () => {
		const { baseline, state, pos } = start(IMAGE);
		const right = run(state, place(pos, "right"));
		expect(serializeDoc(right.doc, baseline)).toBe(
			fileOf('<Image src={img} alt="A cat" side="right" />'),
		);
		const left = run(right, place(pos, "left"));
		expect(serializeDoc(left.doc, baseline)).toBe(
			fileOf('<Image src={img} alt="A cat" side="left" />'),
		);
		const back = run(left, place(pos, null));
		expect(serializeDoc(back.doc, baseline)).toBe(fileOf(IMAGE));
		expect(serializeDoc(run(left, undo).doc, baseline)).toBe(
			serializeDoc(right.doc, baseline),
		);
		expect(serializeDoc(run(right, undo).doc, baseline)).toBe(fileOf(IMAGE));
	});

	test("rotate is written only away from the default and keeps the layout", () => {
		const { baseline, state, pos } = start(LONG);
		const right = run(state, place(pos, "right"));
		const zero = run(right, tilt(pos, 0));
		expect(serializeDoc(zero.doc, baseline)).toBe(
			fileOf(
				'<Image\n\tsrc={img}\n\talt="A long description of a cat"\n\tside="right"\n\trotate={0}\n>\n\tCaption\n</Image>',
			),
		);
		const plain = run(zero, tilt(pos, 4));
		expect(serializeDoc(plain.doc, baseline)).toBe(
			serializeDoc(right.doc, baseline),
		);
		expect(serializeDoc(run(zero, undo).doc, baseline)).toBe(
			serializeDoc(right.doc, baseline),
		);
		expect(serializeDoc(run(run(zero, undo), undo).doc, baseline)).toBe(
			fileOf(LONG),
		);
	});

	test.each(["carousel", "gallery", "panorama"] as ImageForm[])(
		"turning a side image into %s drops side and rotate, ⌘Z restores them",
		(form) => {
			const SIDE = '<Image src={img} alt="A cat" side="left" rotate={-6} />';
			const { baseline, state, pos } = start(SIDE);
			const wrapped = run(state, convertImageForm(pos, form));
			const file = serializeDoc(wrapped.doc, baseline);
			expect(file).not.toContain("side=");
			expect(file).not.toContain("rotate=");
			expect(file).toContain('<Image src={img} alt="A cat" />');
			expect(serializeDoc(run(wrapped, undo).doc, baseline)).toBe(fileOf(SIDE));
		},
	);
});
