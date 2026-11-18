import type { Node as PmNode } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { frameBox, type Rect } from "./geometry";

export const GRIP_MEDIA = "img, video, picture, canvas, .full-bleed";

const WORDS = 4;
const LETTERS = 32;

export const gripCopy = (footnote: boolean) =>
	footnote
		? {
				tip: "Click for actions",
				keys: "Mod-/",
				hint: "⇧-click selects through here",
			}
		: {
				tip: "Drag to move · Click for actions",
				keys: "Mod-/",
				hint: "/ inserts a block below · ⇧-click selects through here",
			};

const KINDS: Record<string, string> = {
	paragraph: "Paragraph",
	blockquote: "Quote",
	bulletList: "List",
	orderedList: "List",
	listItem: "List item",
	codeBlock: "Code",
	horizontalRule: "Divider",
	table: "Table",
	footnoteDefinition: "Footnote",
};

const kindOf = (node: PmNode) => {
	if (node.type.name === "heading") return `Heading ${node.attrs.level ?? 1}`;
	const known = KINDS[node.type.name];
	if (known) return known;
	const name = node.type.name.replace(/([a-z])([A-Z])/g, "$1 $2");
	return name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
};

const firstWords = (text: string) => {
	const words = text.trim().split(/\s+/).filter(Boolean);
	const lead = words.slice(0, WORDS).join(" ");
	const short = lead.length > LETTERS ? lead.slice(0, LETTERS).trimEnd() : lead;
	return short && (short.length < text.trim().length ? `${short}…` : short);
};

export const describeBlock = (node: PmNode) => {
	const words = firstWords(node.textContent);
	return words ? `${kindOf(node)}: ${words}` : kindOf(node);
};

const overlaps = (a: DOMRect, b: Rect) =>
	a.width > 0 &&
	a.height > 0 &&
	a.left < b.right &&
	a.right > b.left &&
	a.top < b.bottom &&
	a.bottom > b.top;

export const gripOverMedia = (view: EditorView, grip: Rect) => {
	const frame = frameBox(view);
	const box = {
		left: grip.left + frame.left,
		right: grip.right + frame.left,
		top: grip.top + frame.top,
		bottom: grip.bottom + frame.top,
	};
	return Array.from(view.dom.querySelectorAll(GRIP_MEDIA)).some((element) =>
		overlaps(element.getBoundingClientRect(), box),
	);
};
