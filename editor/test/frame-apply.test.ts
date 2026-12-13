import "./dom";
import { describe, expect, test } from "bun:test";
import { EditorState, NodeSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { history, redo, undo } from "prosemirror-history";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "../src/mdx-doc/serialize";
import { applyFramePoster, posterOwner } from "../src/media/frame-apply";
import { byName, find } from "./doc-fixture";

const IMPORTS = [
	'import clip from "./c4fe.webm";',
	'import clip2 from "./c4fe-hvc1.mp4";',
	'import clipPoster from "./c4fe-poster.avif";',
	"",
	"",
].join("\n");

const open = (body: string) => {
	const baseline = createBaseline(`${IMPORTS}${body}\n`);
	const view = new EditorView(document.createElement("div"), {
		state: EditorState.create({
			doc: docFromBaseline(baseline),
			plugins: [history()],
		}),
	});
	const text = () => serializeDoc(view.state.doc, baseline);
	return { view, text };
};

const select = (view: EditorView, pos: number) =>
	view.dispatch(
		view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)),
	);

describe("applying a frame poster", () => {
	test("swaps only the poster value and keeps the attribute order", () => {
		const { view, text } = open(
			'<Video src={clip} srcHvc1={clip2} poster={clipPoster} alt="A clip" autoplay />',
		);
		const pos = find(view.state.doc, byName("video"));
		select(view, pos);
		const owner = posterOwner(
			view.state.doc,
			{ src: "clip", poster: "clipPoster" },
			pos,
		);
		expect(applyFramePoster(view, owner, "clipPoster2")).toBe(true);
		expect(text()).toContain(
			'<Video src={clip} srcHvc1={clip2} poster={clipPoster2} alt="A clip" autoplay />',
		);
		expect(view.state.selection).toBeInstanceOf(NodeSelection);
		expect(view.state.selection.from).toBe(pos);
		undo(view.state, view.dispatch);
		expect(text()).toContain("poster={clipPoster} ");
		redo(view.state, view.dispatch);
		expect(text()).toContain("poster={clipPoster2} ");
	});

	test("adds a missing poster right after Safari HEVC", () => {
		const { view, text } = open(
			'<Video src={clip} srcHvc1={clip2} alt="Old clip" />',
		);
		const near = find(view.state.doc, byName("video"));
		const owner = posterOwner(
			view.state.doc,
			{ src: "clip", poster: null },
			near,
		);
		expect(applyFramePoster(view, owner, "clipPoster")).toBe(true);
		expect(text()).toContain(
			'<Video src={clip} srcHvc1={clip2} poster={clipPoster} alt="Old clip" />',
		);
	});

	test("finds the video by its source and poster even after edits move it", () => {
		const { view, text } = open(
			[
				"First paragraph.",
				"",
				'<Video src={clip} poster={clipPoster} alt="one" />',
				"",
				'<Video src={clip} poster={clipPoster} alt="two" />',
			].join("\n"),
		);
		const [, second] = (() => {
			const found: number[] = [];
			view.state.doc.descendants((node, pos) => {
				if (node.type.name === "video") found.push(pos);
				return node.type.name !== "video";
			});
			return found;
		})();
		const owner = posterOwner(
			view.state.doc,
			{ src: "clip", poster: "clipPoster" },
			second,
		);
		view.dispatch(view.state.tr.insertText("Longer ", 1));
		expect(applyFramePoster(view, owner, "clipPoster2")).toBe(true);
		expect(text()).toContain(
			'<Video src={clip} poster={clipPoster} alt="one" />',
		);
		expect(text()).toContain(
			'<Video src={clip} poster={clipPoster2} alt="two" />',
		);
	});

	test("does nothing once the video is gone or has another poster", () => {
		const { view } = open('<Video src={clip} poster={other} alt="" />');
		const owner = {
			...posterOwner(view.state.doc, { src: "clip", poster: "clipPoster" }, 0),
			count: 1,
			ordinal: 0,
		};
		expect(applyFramePoster(view, owner, "clipPoster2")).toBe(false);
	});
});
