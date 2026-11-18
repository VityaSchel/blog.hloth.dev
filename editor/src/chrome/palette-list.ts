export const stepLabel = (
	labels: string[],
	selected: string,
	delta: number,
) => {
	const index = labels.indexOf(selected);
	const from = index < 0 ? (delta > 0 ? labels.length - 1 : 0) : index;
	return labels[(from + delta + labels.length) % labels.length];
};

export const PAGE = 6;

export type ListKey =
	| "next"
	| "previous"
	| "first"
	| "last"
	| "pageDown"
	| "pageUp";

const KEYS: Record<string, ListKey> = {
	ArrowDown: "next",
	ArrowUp: "previous",
	Home: "first",
	End: "last",
	PageDown: "pageDown",
	PageUp: "pageUp",
};

export const listKey = (event: KeyboardEvent): ListKey | null =>
	event.altKey || event.metaKey || event.ctrlKey || event.shiftKey
		? null
		: (KEYS[event.key] ?? null);

export const moveActive = (
	ids: string[],
	active: string | null,
	key: ListKey,
): string | null => {
	if (!ids.length) return null;
	const last = ids.length - 1;
	const index = active === null ? -1 : ids.indexOf(active);
	if (key === "first") return ids[0];
	if (key === "last") return ids[last];
	if (key === "next") return ids[index < 0 ? 0 : (index + 1) % ids.length];
	if (key === "previous")
		return ids[index < 0 ? last : (index - 1 + ids.length) % ids.length];
	if (key === "pageDown") return ids[Math.min(last, Math.max(index, 0) + PAGE)];
	return ids[Math.max(0, index - PAGE)];
};

export const paletteMessage = (
	labels: string[],
	active: string | null,
	query: string,
) => {
	if (!labels.length) return `No blocks match “${query}”`;
	const index = active === null ? -1 : labels.indexOf(active);
	if (index < 0)
		return `${labels.length} ${labels.length === 1 ? "block" : "blocks"}`;
	return `${labels[index]}, ${index + 1} of ${labels.length}`;
};

const LIST_MAX = 360;
const LIST_MIN = 176;
const SURFACE_CHROME = 76;
const BELOW_MARGIN = 48;

export const listCap = (slash: boolean, below: number) => {
	if (slash) return 224;
	const fits = below - SURFACE_CHROME - BELOW_MARGIN;
	return fits < LIST_MIN ? LIST_MAX : Math.min(LIST_MAX, fits);
};
