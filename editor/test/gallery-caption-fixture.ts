import { EditorState } from "prosemirror-state";
import { history } from "prosemirror-history";
import { carouselItemGuard } from "../src/plugins/carousel-item-guard";
import { load } from "./carousel-fixture";

export const GRID = [
	"<Gallery>",
	'\t<Image src={one} alt="Cell" />',
	"\t<Image",
	'\t\talt="Tall"',
	"\t\tsrc={one}",
	"\t/>",
	'\t<Image src={one} alt="Kept">Kept caption</Image>',
	'\t<Video src="https://example.org/clip.mp4" />',
	"</Gallery>",
	"",
].join("\n");

export const opened = (source = GRID) => {
	const { baseline, state } = load(source);
	return {
		baseline,
		state: EditorState.create({
			doc: state.doc,
			plugins: [history(), carouselItemGuard()],
		}),
	};
};
