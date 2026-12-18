import type { EditorView } from "prosemirror-view";
import {
	anchorAt,
	anchorAtCaret,
	caretAnchor,
	componentAnchor,
	emojiAnchor,
	revealBlock,
	textAnchor,
} from "./anchors";
import { pointerOnChrome, trackPointer, type Point } from "./pointer-track";
import { edgeHoverTracker } from "./wrapper-edge";
import { surfaceHost } from "./surface-host.svelte";
import { hasSettings } from "../mdx-doc/schema";
import { selectedByDrop } from "../plugins/drop-selection";
import { selectedByEscape } from "../plugins/node-typing";
import { emojiTargetKey } from "../plugins/click";
import { blockModeHead } from "./block-mode-exit";
import { isBlockSelection } from "../plugins/block-selection";
import { enterBlockMode, hotkeyMenuPos, menuTarget } from "./block-menu-run";
import type { Anchor, Origin } from "./surfaces";
import {
	isContextRequest,
	isSlashRequest,
	pendingRequest,
	requestChrome,
	slashQuery,
} from "../plugins/chrome";

export const chromeState = (
	view: EditorView,
	version: () => number,
	layout: () => number,
) => {
	const host = surfaceHost(view, version, layout);
	let pointer = $state<Point | null>(null);

	let tracking: ReturnType<typeof trackPointer> | null = null;
	$effect(() => {
		tracking = trackPointer((next) => (pointer = next));
		return tracking.stop;
	});
	let inBlockMode = false;
	$effect(() => {
		void version();
		const now = isBlockSelection(view.state.selection);
		if (now && !inBlockMode) tracking?.blockMode();
		inBlockMode = now;
	});

	const trackHover = edgeHoverTracker(() => {
		if (!pointerOnChrome()) pointer &&= { ...pointer };
	});
	const text = $derived((void version(), void layout(), textAnchor(view)));
	const hover = $derived(
		(void version(), void layout(), trackHover(view, pointer)),
	);
	const component = $derived(
		(void version(), void layout(), componentAnchor(view)),
	);
	const emoji = $derived((void version(), void layout(), emojiAnchor(view)));
	const request = $derived((void version(), pendingRequest(view.state)));
	const slash = $derived(isSlashRequest(request) ? request.slash : null);
	const slashText = $derived(
		(void version(),
		slash === null ? "" : (slashQuery(view.state, slash) ?? "")),
	);
	const slashRect = $derived(
		(void version(),
		void layout(),
		slash === null ? null : caretAnchor(view, slash)),
	);
	const surface = $derived(host.surface);
	const inspectorTarget = $derived(
		surface?.kind === "inspector" && component && surface.pos === component.pos
			? component
			: null,
	);

	const clearRequest = () => requestChrome(view, null);
	const edit = (pos: number) => host.inspect(pos, true);
	const openMenu = (pos: number, origin: Origin, anchor: Anchor = "grip") => {
		const target = menuTarget(view.state, pos);
		enterBlockMode(view, target);
		host.openMenu(target, origin, anchor);
	};

	$effect(() => {
		const asked = request;
		if (!isContextRequest(asked)) return;
		clearRequest();
		const { pos, x, y } = asked.context;
		openMenu(pos, "pointer", { x, y });
	});

	let autoOpened: number | null = null;
	$effect(() => {
		if (!component) return void (autoOpened = null);
		if (!component.selected || autoOpened === component.pos) return;
		if (selectedByDrop(view)) return;
		if (selectedByEscape(view.state)) return;
		autoOpened = component.pos;
		if (hasSettings(component.spec) && !inspectorTarget)
			host.inspect(component.pos);
	});

	$effect(() => {
		if (emoji || slashRect) host.close();
		else if (surface?.kind === "inspector" && !component) host.close();
	});

	$effect(() => {
		const asked = request;
		if (asked !== "insert-below" && asked !== "insert-above") return;
		clearRequest();
		const head = blockModeHead(view.state.selection);
		if (head === null) return;
		revealBlock(view, head);
		host.openBlock("insert", head, "block-mode", asked === "insert-above");
	});

	$effect(() => {
		const asked = request;
		if (asked === "emoji") clearRequest();
		if (asked !== "inspect" && asked !== "block" && asked !== "reveal") return;
		clearRequest();
		if (asked === "inspect" && component) edit(component.pos);
		if (asked === "reveal" && component && hasSettings(component.spec))
			host.inspect(component.pos);
		const head = blockModeHead(view.state.selection);
		const caret =
			asked !== "block"
				? null
				: head === null
					? anchorAtCaret(view)
					: anchorAt(view, head);
		if (!caret) return;
		revealBlock(view, caret.pos);
		openMenu(hotkeyMenuPos(view.state, caret.pos), "hotkey");
	});

	return {
		host,
		edit,
		openMenu,
		clearRequest,
		clearEmoji: () =>
			view.dispatch(view.state.tr.setMeta(emojiTargetKey, null)),
		get text() {
			return text;
		},
		get hover() {
			return hover;
		},
		get emoji() {
			return emoji;
		},
		get request() {
			return request;
		},
		get slash() {
			return slash;
		},
		get slashText() {
			return slashText;
		},
		get slashRect() {
			return slashRect;
		},
		get surface() {
			return surface;
		},
		get inspectorTarget() {
			return inspectorTarget;
		},
	};
};
