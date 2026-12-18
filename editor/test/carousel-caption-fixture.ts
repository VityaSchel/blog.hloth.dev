import { EditorState } from "prosemirror-state";
import { history } from "prosemirror-history";
import type { Node as PmNode } from "prosemirror-model";
import { carouselItemGuard } from "../src/plugins/carousel-item-guard";
import { load } from "./carousel-fixture";

export const PICTURES = [
	"Before.",
	"",
	"<Carousel>",
	"\t<Image",
	'\t\talt="First"',
	"\t\tsrc={one}",
	"\t/>",
	'\t<Image src={one} alt="Second">',
	"\t\tKept",
	"\t</Image>",
	'\t<Video src="https://example.org/clip.mp4" />',
	"</Carousel>",
	"",
	"<Gallery>",
	'\t<Image src={one} alt="Cell" />',
	'\t<Image src={one} alt="Other cell" />',
	"</Gallery>",
	"",
	'<Image src={one} alt="Alone" />',
	"",
	"After.",
	"",
].join("\n");

export const CAPTIONED = PICTURES.replace(
	'\t<Image\n\t\talt="First"\n\t\tsrc={one}\n\t/>',
	'\t<Image\n\t\talt="First"\n\t\tsrc={one}\n\t>\n\t\tCaption\n\t</Image>',
);

export const opened = () => {
	const { baseline, state } = load(PICTURES);
	return {
		baseline,
		state: EditorState.create({
			doc: state.doc,
			plugins: [history(), carouselItemGuard()],
		}),
	};
};

export const items = (doc: PmNode, album: string) => {
	const found: number[] = [];
	doc.descendants((node, pos) => {
		if (node.type.name !== album) return true;
		node.forEach((_item, offset) => found.push(pos + 1 + offset));
		return false;
	});
	return found;
};

export const alone = (doc: PmNode) => {
	let at = -1;
	doc.forEach((node, offset) => {
		if (node.type.name === "image") at = offset;
	});
	return at;
};
