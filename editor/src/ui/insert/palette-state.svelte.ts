import type { Insertable } from "../../chrome/insertables";
import { insertables } from "../../chrome/insertables";
import { confidentMatch, rankFlat, rankGroups } from "../../chrome/palette";
import { moveActive, type ListKey } from "../../chrome/palette-list";

export type PaletteMode = "insert" | "slash";

export const paletteState = (mode: () => PaletteMode, query: () => string) => {
	const bare = $derived(!query().trim());
	const groups = $derived(
		bare ? insertables : mode() === "insert" ? rankGroups(query()) : null,
	);
	const rows: Insertable[] = $derived(
		groups ? groups.flatMap((group) => group.items) : rankFlat(query()),
	);
	const ids = $derived(rows.map((item) => item.id));
	let active = $state<string | null>(null);
	let keyed = $state(false);

	$effect.pre(() => {
		const first = mode() === "insert" || confidentMatch(query());
		active = first ? (rows[0]?.id ?? null) : null;
		keyed = false;
	});

	return {
		get groups() {
			return groups;
		},
		get rows() {
			return rows;
		},
		get active() {
			return active;
		},
		get keyed() {
			return keyed;
		},
		get current() {
			return rows.find((item) => item.id === active) ?? null;
		},
		hover: (id: string) => {
			active = id;
			keyed = false;
		},
		move: (key: ListKey) => {
			active = moveActive(ids, active, key);
			keyed = true;
		},
	};
};
