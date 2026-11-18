import type { InvariantInput, Violation } from "./invariant-types";

export const surfaceViolations = (input: InvariantInput): Violation[] => {
	const found: Violation[] = [];
	const vw = document.documentElement.clientWidth;
	const vh = window.innerHeight;
	const name = (element: Element) => {
		const slot = element.getAttribute("data-slot");
		const role = element.getAttribute("role");
		const label = element.getAttribute("aria-label");
		return `${element.tagName.toLowerCase()}${slot ? `[data-slot=${slot}]` : ""}${role ? `[role=${role}]` : ""}${label ? ` "${label}"` : ""}`;
	};
	const visible = (element: Element) => {
		const rect = element.getBoundingClientRect();
		const style = getComputedStyle(element);
		return (
			rect.width > 0 &&
			rect.height > 0 &&
			style.visibility !== "hidden" &&
			Number(style.opacity) > 0
		);
	};
	const overlap = (a: DOMRect, b: DOMRect) =>
		Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
		Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
	const px = (value: string) => Number.parseFloat(value) || 0;
	const token = (variable: string, fallback: number) => {
		const raw = getComputedStyle(document.documentElement)
			.getPropertyValue(variable)
			.trim();
		return raw.endsWith("rem") ? px(raw) * 16 : px(raw) || fallback;
	};
	const surfaces = Array.from(document.querySelectorAll(input.floating)).filter(
		(element) =>
			visible(element) &&
			!element.parentElement?.closest(input.floating) &&
			!element.matches(input.sheet),
	);
	const inspectors = Array.from(
		document.querySelectorAll(input.inspector),
	).filter(visible);
	const anchorOf = (surface: Element) => {
		const id = surface.id;
		const byId = id
			? document.querySelector(
					`[aria-controls="${CSS.escape(id)}"],[aria-describedby~="${CSS.escape(id)}"]`,
				)
			: null;
		if (byId) return byId;
		if (surface.matches("[data-slot=tooltip-content],[role=tooltip]"))
			return document.querySelector(
				"[data-tooltip-trigger][data-state=delayed-open],[data-tooltip-trigger][data-state=instant-open]",
			);
		return null;
	};
	const tiers: [string, string, number, number[]][] = [
		["[data-slot=tooltip-content]", "--radius-md", 6, [4, 8]],
		["[data-slot=dropdown-menu-content]", "--radius-xl", 10, [4]],
		["[data-slot=dropdown-menu-sub-content]", "--radius-xl", 10, [4]],
		["[data-slot=select-content]", "--radius-xl", 10, [4]],
		["[data-slot=popover-content]", "--radius-xl", 10, [4, 12]],
		["[data-slot=hover-card-content]", "--radius-xl", 10, [4, 12]],
		["[data-slot=dialog-content]", "--radius-xl", 10, [16]],
		["[data-slot=alert-dialog-content]", "--radius-xl", 10, [16]],
		["[data-sonner-toast]", "--radius-xl", 10, []],
	];
	for (const surface of surfaces) {
		const rect = surface.getBoundingClientRect();
		const edges = [rect.left, rect.top, vw - rect.right, vh - rect.bottom];
		const closest = Math.min(...edges);
		if (closest < input.minEdge - 0.5)
			found.push({
				rule: "viewport-gutter",
				target: name(surface),
				detail: `${closest.toFixed(1)} px from the viewport edge, at least ${input.minEdge}`,
			});
		const anchor = anchorOf(surface);
		const inspector = surface.matches(input.inspector);
		if (anchor && !inspector && overlap(rect, anchor.getBoundingClientRect()))
			found.push({
				rule: "covers-anchor",
				target: name(surface),
				detail: `intersects its anchor ${name(anchor)}`,
			});
		const tier = tiers.find(([selector]) => surface.matches(selector));
		if (!tier) continue;
		const style = getComputedStyle(surface);
		const radius = px(style.borderTopLeftRadius);
		const expected = token(tier[1], tier[2]);
		if (Math.abs(radius - expected) > 0.5)
			found.push({
				rule: "surface-radius",
				target: name(surface),
				detail: `radius ${radius}, the tier uses ${expected} (${tier[1]})`,
			});
		const padding = [style.paddingTop, style.paddingLeft].map(px);
		if (tier[3].length && padding.some((value) => !tier[3].includes(value)))
			found.push({
				rule: "surface-padding",
				target: name(surface),
				detail: `padding ${padding.join(" × ")}, the tier allows ${tier[3].join(" or ")}`,
			});
	}
	for (const control of Array.from(
		document.querySelectorAll(input.gutterControls),
	)) {
		if (!visible(control)) continue;
		const rect = control.getBoundingClientRect();
		const closest = Math.min(rect.left, vw - rect.right);
		if (closest < input.minEdge - 0.5)
			found.push({
				rule: "viewport-gutter",
				target: name(control),
				detail: `gutter control ${closest.toFixed(1)} px from the viewport edge`,
			});
	}
	for (const inspector of inspectors) {
		const panel = inspector.getBoundingClientRect();
		const block = document.querySelector(
			".ProseMirror-selectednode,[data-postkit-inspector-target]",
		);
		if (!block) continue;
		const target = block.getBoundingClientRect();
		const column = document
			.querySelector(".ProseMirror")
			?.getBoundingClientRect();
		const docked = panel.width >= vw - 1;
		const room = docked ? Math.max(0, panel.top) : vh;
		const keep =
			target.height <= room ? target.height : Math.min(120, target.height);
		const left =
			column && target.width > column.width + 1 ? column.left : target.left;
		const right =
			column && target.width > column.width + 1 ? column.right : target.right;
		const kept = new DOMRect(left, target.top, right - left, keep);
		if (overlap(panel, kept))
			found.push({
				rule: "inspector-coverage",
				target: name(inspector),
				detail: `covers the protected ${Math.round(keep)} px of ${name(block)}`,
			});
	}
	const sheetControls = Array.from(
		document.querySelectorAll(input.sheet),
	).flatMap((sheet) =>
		Array.from(
			sheet.querySelectorAll(
				"button,a[href],input,select,textarea,[role=button],[role=switch],[tabindex]",
			),
		),
	);
	for (const surface of surfaces)
		for (const control of sheetControls)
			if (
				!surface.contains(control) &&
				visible(control) &&
				overlap(
					surface.getBoundingClientRect(),
					control.getBoundingClientRect(),
				)
			)
				found.push({
					rule: "covers-sheet-control",
					target: name(surface),
					detail: `intersects ${name(control)} of the sheet`,
				});
	return found;
};
