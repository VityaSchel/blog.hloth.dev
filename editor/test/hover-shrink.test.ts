import { afterEach, describe, expect, test } from "bun:test";
import "./dom";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { edgeHoverTracker } from "../src/chrome/wrapper-edge";
import { trackPointer } from "../src/chrome/pointer-track";
import { docOf } from "./doc-fixture";

const mounted: EditorView[] = [];

afterEach(() => {
	for (const view of mounted.splice(0)) view.destroy();
});

const mount = (source: string, pos: number) => {
	const host = document.body.appendChild(document.createElement("div"));
	const view = new EditorView(host, {
		state: EditorState.create({ doc: docOf(source) }),
	});
	view.posAtCoords = () => ({
		pos: Math.min(pos, view.state.doc.content.size),
		inside: -1,
	});
	mounted.push(view);
	return view;
};

const shrink = (view: EditorView, to: number) =>
	view.dispatch(view.state.tr.delete(to, view.state.doc.content.size));

const cut = (view: EditorView, from: number) =>
	view.dispatch(view.state.tr.delete(0, from));

const overChrome = () => {
	const chrome = document.body.appendChild(document.createElement("div"));
	chrome.className = "postkit-chrome";
	const tracking = trackPointer(() => {});
	const move = (target: Element) =>
		target.dispatchEvent(new PointerEvent("pointermove", { bubbles: true }));
	move(chrome);
	return () => {
		move(document.body);
		tracking.stop();
		chrome.remove();
	};
};

describe("a held block past the end of a shrunk document", () => {
	test("the hover drops the stale block instead of throwing", () => {
		const view = mount("Alpha.\n\nBeta.\n\nGamma.", 16);
		const track = edgeHoverTracker(() => {});
		expect(track(view, { x: 0, y: 0 })?.pos).toBe(15);
		shrink(view, 8);
		const anchor = track(view, { x: 0, y: 0 });
		expect(anchor?.pos).toBe(0);
		expect(view.state.doc.nodeAt(anchor!.pos)).toBe(anchor!.node);
	});

	test("an edge-held list past the end is dropped instead of throwing", () => {
		const view = mount("Alpha.\n\nBeta.\n\n- one\n- two", 16);
		const track = edgeHoverTracker(() => {});
		const held = track(view, { x: 0, y: 0 });
		expect(held?.edge).toBe(true);
		expect(held?.node.type.name).toBe("list");
		shrink(view, 8);
		const anchor = track(view, { x: 0, y: 0 });
		expect(anchor?.pos).toBe(0);
		expect(view.state.doc.nodeAt(anchor!.pos)).toBe(anchor!.node);
	});

	test("a resting handle remeasured past the end follows its block", () => {
		const view = mount("Alpha.\n\nBeta.\n\n- a", 16);
		const track = edgeHoverTracker(() => {});
		const held = track(view, { x: 0, y: 0 });
		expect(held?.pos).toBe(15);
		const leave = overChrome();
		cut(view, 15);
		const kept = track(view, { x: 0, y: 0 });
		shrink(view, 0);
		const gone = track(view, { x: 0, y: 0 });
		leave();
		expect(kept?.pos).toBe(0);
		expect(kept?.node).toBe(held!.node);
		expect(gone).toBeNull();
	});
});
