import type { EditorView } from "prosemirror-view";
import type { Platform } from "blog.hloth.dev-shared/src/shortcut-format";
import type { KeyInput } from "../../commands/match";
import { platform as detected } from "../../commands/platform";
import { registry } from "../../commands/registry";
import { matchesEntry } from "../../commands/run";
import type { CommandEntry } from "../../commands/types";

export const REGION_ORDER = ["document", "uploads", "inspector"] as const;
export type RegionId = (typeof REGION_ORDER)[number];
export type RegionStep = 1 | -1;

export const REGION_ATTRIBUTE = "data-focus-region";
export const NEXT_REGION = "region.next";
export const PREVIOUS_REGION = "region.previous";

export type Region = {
	id: RegionId;
	roots: () => HTMLElement[];
	initial?: (root: HTMLElement) => HTMLElement | null;
	enter?: () => void;
};

const FOCUSABLE = [
	"a[href]",
	"button:not(:disabled)",
	"input:not(:disabled, [type=hidden])",
	"select:not(:disabled)",
	"textarea:not(:disabled)",
	"[contenteditable=true]",
	"[tabindex]:not([tabindex='-1'])",
].join(", ");

const FIELD = "textarea, input:not([type=hidden]), select, [role=switch]";
const MODAL = "[role=menu], [aria-modal=true]";

const usable = (element: HTMLElement) =>
	element.isConnected &&
	element.matches(FOCUSABLE) &&
	!element.closest("[hidden], [inert], [aria-hidden=true]");

export const focusablesIn = (root: HTMLElement): HTMLElement[] =>
	[root, ...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(usable);

export const firstField = (root: HTMLElement) =>
	focusablesIn(root).find((element) => element.matches(FIELD)) ?? null;

export const regionStep = (
	event: KeyInput,
	platform: Platform = detected,
	entries: CommandEntry[] = registry,
): RegionStep | 0 => {
	if (matchesEntry(event, NEXT_REGION, platform, entries)) return 1;
	if (matchesEntry(event, PREVIOUS_REGION, platform, entries)) return -1;
	return 0;
};

const rank = (id: RegionId) => REGION_ORDER.indexOf(id);

export class FocusRegions {
	readonly #regions: Region[];
	readonly #last = new Map<RegionId, HTMLElement>();

	constructor(regions: Region[]) {
		this.#regions = [...regions].sort((a, b) => rank(a.id) - rank(b.id));
	}

	present(): Region[] {
		return this.#regions.filter((region) =>
			region.roots().some((root) => focusablesIn(root).length > 0),
		);
	}

	regionOf(target: Node | null): Region | undefined {
		if (!target) return undefined;
		let found: { region: Region; root: HTMLElement } | undefined;
		for (const region of this.#regions)
			for (const root of region.roots())
				if (root.contains(target) && (!found || found.root.contains(root)))
					found = { region, root };
		return found?.region;
	}

	remember(target: EventTarget | null) {
		if (!(target instanceof HTMLElement)) return;
		const region = this.regionOf(target);
		if (region) this.#last.set(region.id, target);
	}

	#targetIn(region: Region): HTMLElement | null {
		const roots = region.roots();
		const last = this.#last.get(region.id);
		if (last && usable(last) && roots.some((root) => root.contains(last)))
			return last;
		for (const root of roots) {
			const found = region.initial?.(root) ?? focusablesIn(root)[0];
			if (found) return found;
		}
		return null;
	}

	#neighbour(step: RegionStep, current: Region | undefined) {
		const present = this.present();
		const from = current ? rank(current.id) : step > 0 ? -1 : Infinity;
		const ahead = present.filter((region) =>
			step > 0 ? rank(region.id) > from : rank(region.id) < from,
		);
		return step > 0
			? (ahead[0] ?? present[0])
			: (ahead.at(-1) ?? present.at(-1));
	}

	move(step: RegionStep, active: Element | null): RegionId | undefined {
		const current = this.regionOf(active);
		const next = this.#neighbour(step, current);
		if (!next || next.id === current?.id) return current?.id;
		if (next.enter) next.enter();
		else this.#targetIn(next)?.focus();
		return next.id;
	}
}

const marked = (owner: Document, id: RegionId) => () => [
	...owner.querySelectorAll<HTMLElement>(`[${REGION_ATTRIBUTE}="${id}"]`),
];

export const editorRegions = (view: EditorView): Region[] => {
	const owner = view.dom.ownerDocument;
	return [
		{ id: "document", roots: () => [view.dom], enter: () => view.focus() },
		{ id: "uploads", roots: marked(owner, "uploads") },
		{ id: "inspector", roots: marked(owner, "inspector"), initial: firstField },
	];
};

export const installFocusRegions = (
	view: EditorView,
	platform: Platform = detected,
	entries: CommandEntry[] = registry,
) => {
	const regions = new FocusRegions(editorRegions(view));
	const owner = view.dom.ownerDocument;
	const host = owner.defaultView;
	const onfocusin = (event: FocusEvent) => regions.remember(event.target);
	const onkeydown = (event: KeyboardEvent) => {
		if (event.isComposing || event.defaultPrevented) return;
		const step = regionStep(event, platform, entries);
		if (!step) return;
		event.preventDefault();
		event.stopPropagation();
		if (!owner.activeElement?.closest(MODAL))
			regions.move(step, owner.activeElement);
	};
	owner.addEventListener("focusin", onfocusin);
	host?.addEventListener("keydown", onkeydown, true);
	return () => {
		owner.removeEventListener("focusin", onfocusin);
		host?.removeEventListener("keydown", onkeydown, true);
	};
};
