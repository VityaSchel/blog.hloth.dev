export type Box = { left: number; top: number; right: number; bottom: number };

export type Violation = { rule: string; target: string; detail: string };

export type InvariantInput = {
	roots: string;
	floating: string;
	inspector: string;
	sheet: string;
	gutterControls: string;
	minEdge: number;
};

export const FLOATING = [
	"[data-slot=tooltip-content]",
	"[data-slot=dropdown-menu-content]",
	"[data-slot=dropdown-menu-sub-content]",
	"[data-slot=popover-content]",
	"[data-slot=hover-card-content]",
	"[data-slot=select-content]",
	"[data-slot=dialog-content]",
	"[data-slot=alert-dialog-content]",
	"[data-sonner-toast]",
	"[role=menu]",
	"[role=listbox]",
	"[role=dialog]",
	"[role=tooltip]",
].join(",");

export const INSPECTOR = ".postkit-inspector-panel,[data-postkit-inspector]";
export const SHEET =
	"[data-postkit-inspector=sheet],[data-postkit-peek],[data-slot=sheet-content]";
export const GUTTER_CONTROLS =
	"[data-postkit-handle] button,[data-postkit-grip],[data-postkit-table-grip]";

export const invariantInput = (capture: string[]): InvariantInput => ({
	roots: [...capture, FLOATING].join(","),
	floating: FLOATING,
	inspector: INSPECTOR,
	sheet: SHEET,
	gutterControls: GUTTER_CONTROLS,
	minEdge: 8,
});
