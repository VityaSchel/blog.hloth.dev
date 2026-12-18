import type { InvariantInput, Violation } from "./invariant-types";

export const controlViolations = (input: InvariantInput): Violation[] => {
	const found: Violation[] = [];
	const name = (element: Element) => {
		const slot = element.getAttribute("data-slot");
		const label =
			element.getAttribute("aria-label") ??
			element.textContent?.trim().slice(0, 32);
		return `${element.tagName.toLowerCase()}${slot ? `[data-slot=${slot}]` : ""}${label ? ` "${label}"` : ""}`;
	};
	const opaque = (element: Element) => {
		for (let node: Element | null = element; node; node = node.parentElement)
			if (getComputedStyle(node).opacity === "0") return false;
		return true;
	};
	const inRegion = (element: Element) => {
		const rect = element.getBoundingClientRect();
		return (
			rect.width > 0 &&
			rect.height > 0 &&
			rect.width > 1 &&
			rect.height > 1 &&
			Boolean(element.closest(input.roots)) &&
			getComputedStyle(element).visibility !== "hidden" &&
			opaque(element) &&
			!element.closest("[aria-hidden=true],[inert]")
		);
	};
	const chrome = (element: Element) => {
		const content = element.closest(".ProseMirror");
		if (!content) return true;
		const island = element.closest("[contenteditable=false]");
		return Boolean(
			island && content.contains(island) && !island.closest("figure,iframe"),
		);
	};
	const all = (selector: string) =>
		Array.from(document.querySelectorAll(selector)).filter(
			(element) => inRegion(element) && chrome(element),
		);
	const interactive = all(
		"button,a[href],input:not([type=hidden]),select,textarea,[role=button],[role=link],[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox],[role=option],[role=switch],[role=checkbox],[role=tab],[tabindex]:not([tabindex='-1']):not([contenteditable])",
	);
	const covers = (element: Element, size: number) => {
		const rect = element.getBoundingClientRect();
		const cx = rect.left + rect.width / 2;
		const cy = rect.top + rect.height / 2;
		const half = size / 2 - 1;
		return [
			[cx - half, cy - half],
			[cx + half, cy - half],
			[cx - half, cy + half],
			[cx + half, cy + half],
		].every(([x, y]) => {
			const hit = document.elementFromPoint(x, y);
			return Boolean(hit && (hit === element || element.contains(hit)));
		});
	};
	for (const element of interactive) {
		const rect = element.getBoundingClientRect();
		const size = element.matches(input.gutterControls) ? 32 : 24;
		const big = rect.width >= size - 0.5 && rect.height >= size - 0.5;
		if (!big && !covers(element, size))
			found.push({
				rule: "hit-target",
				target: name(element),
				detail: `${Math.round(rect.width)}×${Math.round(rect.height)} with no ${size}×${size} hit area`,
			});
	}
	const sized = all(
		"[data-slot=button],[data-slot=input],[data-slot=toggle],[data-slot=tool-button],[data-slot=select-trigger],[data-slot=dropdown-menu-item],[data-slot=command-item]",
	);
	for (const element of sized) {
		const height = element.getBoundingClientRect().height;
		if (![24, 32].some((step) => Math.abs(height - step) <= 0.5))
			found.push({
				rule: "control-height",
				target: name(element),
				detail: `${height.toFixed(1)} px tall, the scale is 24 or 32`,
			});
	}
	for (const element of all("[title]"))
		if (!element.matches("iframe,svg *"))
			found.push({
				rule: "title-attribute",
				target: name(element),
				detail: `title="${element.getAttribute("title")}"`,
			});
	const focused = document.activeElement;
	if (
		focused &&
		focused !== document.body &&
		focused.matches(":focus-visible") &&
		!focused.matches(
			"[role^=menuitem],[role=option],[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[data-slot=command-input]",
		) &&
		inRegion(focused) &&
		chrome(focused)
	) {
		const style = getComputedStyle(focused);
		const probe = document.createElement("span");
		probe.style.color = "var(--ring)";
		document.body.append(probe);
		const ring = getComputedStyle(probe).color;
		probe.remove();
		const outlined =
			style.outlineStyle === "solid" &&
			Number.parseFloat(style.outlineWidth) >= 2 &&
			style.outlineColor === ring;
		if (!outlined && !style.boxShadow.includes(ring))
			found.push({
				rule: "focus-ring",
				target: name(focused),
				detail: `outline ${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}, not the ring token ${ring}`,
			});
	}
	const texts = all("*").filter(
		(element) =>
			getComputedStyle(element).display !== "inline" &&
			Array.from(element.childNodes).some(
				(node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
			),
	);
	for (const element of texts) {
		const style = getComputedStyle(element);
		if (style.textOverflow === "ellipsis") continue;
		if (element.scrollWidth > element.clientWidth + 1)
			found.push({
				rule: "text-overflow",
				target: name(element),
				detail: `content ${element.scrollWidth} px in a ${element.clientWidth} px box`,
			});
	}
	return found;
};
