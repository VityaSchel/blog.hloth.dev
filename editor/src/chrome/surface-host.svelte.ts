import type { EditorView } from "prosemirror-view";
import { untrack } from "svelte";
import { anchorAt } from "./anchors";
import { nodeMapping } from "./surface-mapping";
import {
	blockSurface,
	isBlockSurface,
	reduceSurface,
	targetPos,
	type Anchor,
	type BlockSurface,
	type Origin,
	type Surface,
	type SurfaceEvent,
	type Target,
} from "./surfaces";

export const surfaceHost = (
	view: EditorView,
	version: () => number,
	layout: () => number,
) => {
	let surface = $state<Surface | null>(null);
	let seen = view.state.doc;

	const dispatch = (event: SurfaceEvent) => {
		if (event.type === "open") seen = view.state.doc;
		surface = untrack(() => reduceSurface(surface, event));
	};
	const open = (next: Surface) => dispatch({ type: "open", surface: next });

	$effect(() => {
		void version();
		const doc = view.state.doc;
		if (doc === seen) return;
		const mapping = nodeMapping(seen, doc);
		seen = doc;
		dispatch({ type: "mapped", mapping });
	});

	const block = $derived(isBlockSurface(surface) ? surface : null);
	const pinned = $derived(
		(void version(),
		void layout(),
		block ? anchorAt(view, targetPos(block.target)) : null),
	);

	$effect(() => {
		if (block && !pinned) dispatch({ type: "target-gone" });
	});

	return {
		get surface() {
			return surface;
		},
		get block() {
			return block;
		},
		get pinned() {
			return pinned;
		},
		close: () => dispatch({ type: "close" }),
		closeBlock: () => {
			if (isBlockSurface(surface)) dispatch({ type: "close" });
		},
		inspect: (pos: number, focus = false) =>
			open({ kind: "inspector", pos, focus }),
		source: (pos: number) => open({ kind: "source", pos, focus: false }),
		openBlock: (
			kind: BlockSurface["kind"],
			pos: number,
			origin: Origin,
			above = false,
		) => open(blockSurface(kind, pos, origin, "grip", above)),
		openMenu: (target: Target, origin: Origin, anchor: Anchor = "grip") =>
			open({ kind: "menu", target, origin, anchor }),
	};
};
