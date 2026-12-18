export type Target =
	| { kind: "block"; pos: number }
	| { kind: "range"; from: number; to: number }
	| { kind: "cell"; table: number; row: number; column: number };

export type Origin = "grip" | "hotkey" | "pointer" | "block-mode";

export type Anchor = "grip" | { x: number; y: number };

export type BlockSurface = {
	kind: "menu" | "insert";
	target: Target;
	origin: Origin;
	anchor: Anchor;
	above?: boolean;
};

export type PanelSurface = {
	kind: "inspector" | "source";
	pos: number;
	focus: boolean;
};

export type CellSurface = {
	kind: "cell-menu" | "language";
	target: Target;
	origin: "grip" | "hotkey";
};

export type Surface = BlockSurface | PanelSurface | CellSurface;

export type Mappable = {
	mapResult: (pos: number, assoc?: number) => { pos: number; deleted: boolean };
};

export type SurfaceEvent =
	| { type: "open"; surface: Surface }
	| { type: "close" }
	| { type: "mapped"; mapping: Mappable }
	| { type: "target-gone" };

const mapStart = (mapping: Mappable, pos: number) => {
	const result = mapping.mapResult(pos, 1);
	return result.deleted ? null : result.pos;
};

export const mapTarget = (target: Target, mapping: Mappable): Target | null => {
	if (target.kind === "range") {
		const from = mapping.mapResult(target.from, 1);
		const to = mapping.mapResult(target.to, -1);
		if (from.deleted || to.deleted || to.pos <= from.pos) return null;
		return { kind: "range", from: from.pos, to: to.pos };
	}
	if (target.kind === "cell") {
		const table = mapStart(mapping, target.table);
		return table === null ? null : { ...target, table };
	}
	const pos = mapStart(mapping, target.pos);
	return pos === null ? null : { kind: "block", pos };
};

const withTarget = (surface: Surface): surface is BlockSurface | CellSurface =>
	"target" in surface;

const remap = (surface: Surface, mapping: Mappable): Surface | null => {
	if (!withTarget(surface)) return surface;
	const target = mapTarget(surface.target, mapping);
	return target ? { ...surface, target } : null;
};

export const reduceSurface = (
	state: Surface | null,
	event: SurfaceEvent,
): Surface | null => {
	switch (event.type) {
		case "open":
			return event.surface;
		case "close":
			return null;
		case "mapped":
			return state && remap(state, event.mapping);
		case "target-gone":
			return state && withTarget(state) ? null : state;
	}
};

export const isBlockSurface = (
	surface: Surface | null,
): surface is BlockSurface =>
	surface?.kind === "menu" || surface?.kind === "insert";

export const targetPos = (target: Target) =>
	target.kind === "block"
		? target.pos
		: target.kind === "range"
			? target.from
			: target.table;

export const blockSurface = (
	kind: BlockSurface["kind"],
	pos: number,
	origin: Origin,
	anchor: Anchor = "grip",
	above = false,
): BlockSurface => ({
	kind,
	target: { kind: "block", pos },
	origin,
	anchor,
	...(above ? { above } : {}),
});
