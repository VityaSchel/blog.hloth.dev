import { EditorState } from "prosemirror-state";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import { carouselAt } from "../src/media/carousel";

export const FRONT =
	'---\ntitle: "Carousel"\n---\n\nimport one from "./one.avif";\n\n';

export const load = (body: string) => {
	const baseline = createBaseline(FRONT + body);
	const doc = docFromBaseline(baseline);
	return { baseline, state: EditorState.create({ doc }) };
};

export const carouselPos = (state: EditorState) => {
	let found = -1;
	state.doc.descendants((node, pos) => {
		if (node.type.name === "carousel" && found < 0) found = pos;
		return found < 0;
	});
	return found;
};

export const body = (
	state: EditorState,
	baseline: ReturnType<typeof createBaseline>,
) => serializeDoc(state.doc, baseline).slice(FRONT.length);

export const THREE =
	'<Carousel>\n\t<Image src={one} alt="a" />\n\t<Image src={one} alt="b" />\n\t<Image src={one} alt="c" />\n</Carousel>\n';

export const alts = (state: EditorState) => {
	const carousel = carouselAt(state.doc, carouselPos(state))!;
	return carousel.node.children.map(
		(item) =>
			(item.attrs.attributes as { name?: string; value?: string }[]).find(
				(attribute) => attribute.name === "alt",
			)?.value,
	);
};

export const result = { files: ["abc.avif"], identifiers: ["imgabc"] };
