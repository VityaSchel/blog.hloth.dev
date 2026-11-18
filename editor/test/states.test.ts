import { describe, expect, test } from "bun:test";
import "./dom";
import { EditorState, NodeSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import type { Node as PmNode } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import type { JsxAttribute } from "../src/mdx-doc/attributes";
import {
	blankCopy,
	missingContent,
	missingField,
} from "../src/nodeviews/states";
import { registerCard } from "../src/nodeviews/blank-registry";
import { platform } from "../src/commands/platform";
import {
	needsData,
	placeholderKeydown,
	startContent,
} from "../src/nodeviews/placeholder";
import { chromeRequests, pendingRequest } from "../src/plugins/chrome";
import { keyEvent } from "./key-fixture";

const text = (value: string): JsxAttribute => ({
	kind: "string",
	name: "url",
	value,
});
const expression = (name: string, value: string): JsxAttribute => ({
	kind: "expression",
	name,
	value,
});
const alt = (value: string): JsxAttribute => ({
	kind: "string",
	name: "alt",
	value,
});

const leaf = (type: string, name: string, attributes: JsxAttribute[]) =>
	schema.nodes[type].create({ name, attributes });

const image = (attributes: JsxAttribute[]) =>
	schema.nodes.image.create({ name: "Image", attributes });

const attachments = (children: PmNode[] = []) =>
	schema.nodes.attachments.create(null, children);

const viewWith = (node: PmNode) => {
	const doc = schema.nodes.doc.create(null, [
		node,
		schema.nodes.paragraph.create(),
	]);
	return new EditorView(document.body, {
		state: EditorState.create({
			doc,
			selection: NodeSelection.create(doc, 0),
			plugins: [chromeRequests()],
		}),
	});
};

describe("missing fields", () => {
	test("an image with a source but no alt asks for the alt text in settings", () => {
		const node = image([expression("src", "photo")]);
		expect(missingField(node)).toBe("alt");
		expect(blankCopy(node)).toMatchObject({ run: "settings", prop: "alt" });
	});

	test("complete components need nothing", () => {
		expect(blankCopy(leaf("embed", "Embed", [text("https://x.y")]))).toBe(null);
		const done = image([expression("src", "photo"), alt("")]);
		expect(needsData(done)).toBe(false);
		expect(missingField(done)).toBe(null);
	});

	test("the first missing field follows the prop order", () => {
		expect(missingField(image([]))).toBe("src");
		expect(missingField(leaf("embed", "Embed", [text("")]))).toBe("url");
	});

	test("an empty Attachments block is missing its content", () => {
		expect(missingContent(attachments())).toBe(true);
		expect(missingField(attachments())).toBe("content");
		expect(needsData(attachments())).toBe(true);
		const filled = attachments([schema.nodes.paragraph.create()]);
		expect(missingContent(filled)).toBe(false);
	});
});

const MOD = platform === "mac" ? { metaKey: true } : { ctrlKey: true };
const OTHER = platform === "mac" ? { ctrlKey: true } : { metaKey: true };

const BLANKS = () => [
	leaf("embed", "Embed", [text("")]),
	leaf("richLink", "RichLink", [text("")]),
	leaf("video", "Video", []),
	image([alt("")]),
	attachments(),
];

describe("Enter and Mod-Enter on a selected blank (K35)", () => {
	test("Enter runs the card's main action and opens nothing else", () => {
		for (const node of BLANKS()) {
			const view = viewWith(node);
			let runs = 0;
			registerCard(view.nodeDOM(0)!, { run: () => (runs += 1) });
			expect(placeholderKeydown(view, keyEvent("Enter"))).toBe(true);
			expect(runs).toBe(1);
			expect(pendingRequest(view.state)).toBe(null);
			view.destroy();
		}
	});

	test("Mod-Enter opens settings and leaves the card's action alone", () => {
		for (const node of BLANKS()) {
			const view = viewWith(node);
			let runs = 0;
			registerCard(view.nodeDOM(0)!, { run: () => (runs += 1) });
			const chord = keyEvent("Enter", { ...MOD, code: "Enter" });
			expect(placeholderKeydown(view, chord)).toBe(true);
			expect(chord.defaultPrevented).toBe(true);
			expect(runs).toBe(0);
			expect(pendingRequest(view.state)).toBe("inspect");
			view.destroy();
		}
	});

	test("Enter without a mounted card falls back to settings", () => {
		const view = viewWith(leaf("embed", "Embed", [text("")]));
		expect(placeholderKeydown(view, keyEvent("Enter"))).toBe(true);
		expect(pendingRequest(view.state)).toBe("inspect");
		view.destroy();
	});

	test("leaves other chords and complete components alone; a letter types after the blank (K12)", () => {
		const blank = viewWith(leaf("embed", "Embed", [text("")]));
		for (const init of [{ shiftKey: true }, { altKey: true }, OTHER])
			expect(placeholderKeydown(blank, keyEvent("Enter", init))).toBe(false);
		expect(placeholderKeydown(blank, keyEvent("a"))).toBe(true);
		expect(blank.state.doc.child(1).textContent).toBe("a");
		expect(blank.state.doc.firstChild?.type.name).toBe("embed");
		blank.destroy();
		const done = viewWith(leaf("embed", "Embed", [text("https://x.y")]));
		expect(placeholderKeydown(done, keyEvent("Enter"))).toBe(false);
		expect(placeholderKeydown(done, keyEvent("Enter", MOD))).toBe(false);
		expect(pendingRequest(done.state)).toBe(null);
		done.destroy();
	});
});

describe("starting Attachments content", () => {
	test("adds one empty bullet and puts the caret in it", () => {
		const view = viewWith(attachments());
		expect(startContent(view, 0)).toBe(true);
		const block = view.state.doc.child(0);
		expect(block.child(0).type.name).toBe("list");
		expect(block.child(0).attrs.ordered).toBe(false);
		expect(view.state.selection.$from.parent.type.name).toBe("paragraph");
		expect(view.state.selection.$from.node(-1).type.name).toBe("listItem");
		expect(startContent(view, 0)).toBe(false);
		view.destroy();
	});
});
