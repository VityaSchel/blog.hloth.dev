export type FocusRequest =
	{ kind: "row"; index: number } | { kind: "field"; id: string };

const KEEP_MS = 600;

let pending: { request: FocusRequest; at: number } | null = null;

export const requestFocus = (request: FocusRequest, at = Date.now()) => {
	pending = { request, at };
};

export const takeFocus = <Kind extends FocusRequest["kind"]>(
	kind: Kind,
	now = Date.now(),
) => {
	if (!pending || pending.request.kind !== kind) return null;
	if (now - pending.at > KEEP_MS) return null;
	return pending.request as Extract<FocusRequest, { kind: Kind }>;
};

export const takeFieldIn = (group: string, now = Date.now()) => {
	const asked = takeFocus("field", now);
	return asked?.id.startsWith(`${group}-`) ? asked.id : null;
};

const HOLD_MS = 500;

export const focusAfterShell = (find: () => HTMLElement | null | undefined) => {
	const doc = document;
	const asked = pending;
	const hold = () => {
		const target = find();
		if (target && doc.activeElement !== target)
			target.focus({ preventScroll: true });
	};
	const onfocusin = (event: FocusEvent) => {
		const target = find();
		const root = target?.closest("[data-postkit-inspector]");
		if (
			target &&
			event.target !== target &&
			root?.contains(event.target as Node)
		)
			queueMicrotask(hold);
	};
	const stop = () => {
		if (pending === asked) pending = null;
		doc.removeEventListener("focusin", onfocusin, true);
		doc.removeEventListener("keydown", stop, true);
		doc.removeEventListener("pointerdown", stop, true);
	};
	doc.addEventListener("focusin", onfocusin, true);
	doc.addEventListener("keydown", stop, true);
	doc.addEventListener("pointerdown", stop, true);
	setTimeout(stop, HOLD_MS);
	requestAnimationFrame(() => requestAnimationFrame(hold));
};
