import { EditorState, type Transaction } from "prosemirror-state";
import { schema } from "../src/mdx-doc/schema";
import {
	reduceSurface,
	targetPos,
	type Mappable,
	type Origin,
	type Surface,
	type SurfaceEvent,
} from "../src/chrome/surfaces";
import { nodeMapping } from "../src/chrome/surface-mapping";
import { paragraph } from "./doc-fixture";

export const ORIGINS: Origin[] = ["grip", "hotkey", "pointer", "block-mode"];
export const KINDS = ["menu", "insert"] as const;
export const A = 0;
export const B = 4;
export const C = 8;

export const run = (...events: SurfaceEvent[]) =>
	events.reduce<Surface | null>(reduceSurface, null);

export const open = (surface: Surface): SurfaceEvent => ({
	type: "open",
	surface,
});
export const close: SurfaceEvent = { type: "close" };

export const actsOn = (surface: Surface | null) =>
	surface && "target" in surface ? targetPos(surface.target) : null;

const doc = () =>
	schema.nodes.doc.create(null, [
		paragraph("aa"),
		paragraph("bb"),
		paragraph("cc"),
	]);

export const change = (edit: (state: EditorState) => Transaction) => {
	const tr = edit(EditorState.create({ doc: doc() }));
	return { tr, mappings: [tr.mapping, nodeMapping(tr.before, tr.doc)] };
};

export const mapped = (mapping: Mappable): SurfaceEvent => ({
	type: "mapped",
	mapping,
});
