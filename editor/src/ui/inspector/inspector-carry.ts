import { onDestroy, onMount } from "svelte";

export const CARRY_MS = 250;

export type Carry = { at: number; expanded: boolean; field: string | null };

let carried: Carry | null = null;

export const carryPanel = (
	expanded: boolean,
	field: string | null,
	at = Date.now(),
) => {
	carried = { at, expanded, field };
};

export const takeCarry = (now = Date.now()) => {
	const carry = carried;
	carried = null;
	return carry && now - carry.at <= CARRY_MS ? carry : null;
};

export const focusTracker = (onleave: () => void) => {
	let field: string | null = null;
	return {
		carry: takeCarry(),
		get field() {
			return field;
		},
		forget() {
			field = null;
		},
		focusin(event: FocusEvent) {
			const target = event.target;
			field = target instanceof HTMLElement ? target.id || "" : "";
		},
		focusout(event: FocusEvent) {
			const next = event.relatedTarget;
			const root = event.currentTarget;
			if (!(next instanceof Node) || !(root instanceof Node)) return;
			if (root.contains(next)) return;
			field = null;
			onleave();
		},
	};
};

type Tracker = ReturnType<typeof focusTracker>;

export const keepAcrossRetarget = (
	tracker: Tracker,
	state: () => { expanded: boolean; closing: boolean; panel: Element | null },
	reveal: (field: string) => void,
) => {
	onMount(() => {
		const { carry } = tracker;
		if (carry && carry.field !== null) reveal(carry.field);
	});
	onDestroy(() => {
		const { expanded, closing, panel: root } = state();
		const active = root?.ownerDocument.activeElement;
		const inside = !active || active === active.ownerDocument.body;
		const field = inside || root?.contains(active) ? tracker.field : null;
		if (!closing && (expanded || field !== null)) carryPanel(expanded, field);
	});
};
