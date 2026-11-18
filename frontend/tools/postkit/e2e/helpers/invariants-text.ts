import type { InvariantInput, Violation } from "./invariant-types";

export const textViolations = (input: InvariantInput): Violation[] => {
	const found: Violation[] = [];
	const canvas = document.createElement("canvas");
	canvas.width = 1;
	canvas.height = 1;
	const paint = canvas.getContext("2d", { willReadFrequently: true });
	const rgba = (color: string): [number, number, number, number] => {
		if (!paint) return [0, 0, 0, 1];
		paint.clearRect(0, 0, 1, 1);
		paint.fillStyle = "rgba(0, 0, 0, 0)";
		paint.fillStyle = color;
		paint.fillRect(0, 0, 1, 1);
		const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data;
		return [r, g, b, a / 255];
	};
	const over = (top: number[], bottom: number[]) => {
		const alpha = top[3] + bottom[3] * (1 - top[3]);
		if (!alpha) return [0, 0, 0, 0];
		const mix = (index: number) =>
			(top[index] * top[3] + bottom[index] * bottom[3] * (1 - top[3])) / alpha;
		return [mix(0), mix(1), mix(2), alpha];
	};
	const luminance = ([r, g, b]: number[]) => {
		const linear = (value: number) => {
			const channel = value / 255;
			return channel <= 0.04045
				? channel / 12.92
				: ((channel + 0.055) / 1.055) ** 2.4;
		};
		return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
	};
	const backdrop = (element: Element): number[] | null => {
		const layers: number[][] = [];
		for (let node: Element | null = element; node; node = node.parentElement) {
			const style = getComputedStyle(node);
			if (style.backgroundImage !== "none" || node.matches("img,video,canvas"))
				return null;
			const color = rgba(style.backgroundColor);
			if (color[3] > 0) layers.push(color);
			if (color[3] >= 1) break;
		}
		return layers.reduceRight(
			(below, layer) => over(layer, below),
			[255, 255, 255, 1],
		);
	};
	const name = (element: Element) =>
		`${element.tagName.toLowerCase()} "${element.textContent?.trim().slice(0, 32)}"`;
	const inRegion = (element: Element) => {
		const rect = element.getBoundingClientRect();
		return (
			rect.width > 1 && rect.height > 1 && Boolean(element.closest(input.roots))
		);
	};
	const chrome = (element: Element) => !element.closest(".ProseMirror");
	const elements = Array.from(document.querySelectorAll("body *")).filter(
		(element) =>
			chrome(element) &&
			inRegion(element) &&
			getComputedStyle(element).visibility !== "hidden",
	);
	for (const element of elements) {
		const ownText = Array.from(element.childNodes).some(
			(node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
		);
		if (!ownText || element.closest("[aria-disabled=true],:disabled,.sr-only"))
			continue;
		const background = backdrop(element);
		if (!background) continue;
		const text = over(rgba(getComputedStyle(element).color), background);
		const [light, dark] = [luminance(text), luminance(background)].sort(
			(a, b) => b - a,
		);
		const ratio = (light + 0.05) / (dark + 0.05);
		if (ratio < 4.5)
			found.push({
				rule: "contrast",
				target: name(element),
				detail: `${ratio.toFixed(2)}:1, at least 4.5:1`,
			});
	}
	for (const element of Array.from(
		document.querySelectorAll("[data-unclipped]"),
	)) {
		const root = element.closest(input.roots);
		if (!root || !inRegion(element)) continue;
		const range = document.createRange();
		range.selectNodeContents(element);
		const rect = range.getBoundingClientRect();
		for (let node: Element | null = element; node; node = node.parentElement) {
			const style = getComputedStyle(node);
			const clips = [style.overflowX, style.overflowY].some(
				(overflow) => overflow !== "visible",
			);
			const frame = node.getBoundingClientRect();
			const past = Math.max(
				frame.left - rect.left,
				rect.right - frame.right,
				frame.top - rect.top,
				rect.bottom - frame.bottom,
			);
			if (clips && past > 0.5) {
				found.push({
					rule: "clipped",
					target: name(element),
					detail: `${past.toFixed(1)} px outside ${node.tagName.toLowerCase()}`,
				});
				break;
			}
			if (node === root) break;
		}
	}
	const globals =
		"atomic busy controls current describedby description details disabled dropeffect errormessage flowto grabbed hidden invalid keyshortcuts label labelledby live owns relevant roledescription";
	const allowed: Record<string, string> = {
		button: "expanded pressed haspopup",
		link: "expanded haspopup",
		textbox:
			"activedescendant autocomplete haspopup multiline placeholder readonly required",
		combobox:
			"activedescendant autocomplete expanded haspopup readonly required",
		menu: "activedescendant orientation",
		menubar: "activedescendant orientation",
		menuitem: "expanded haspopup posinset setsize",
		menuitemradio: "checked expanded haspopup posinset setsize",
		menuitemcheckbox: "checked expanded haspopup posinset setsize",
		listbox:
			"activedescendant expanded multiselectable orientation readonly required",
		option: "checked posinset selected setsize",
		toolbar: "activedescendant orientation",
		dialog: "modal",
		alertdialog: "modal",
		status: "",
		tooltip: "",
		region: "",
		group: "activedescendant",
		grid: "activedescendant colcount multiselectable readonly rowcount",
		switch: "checked readonly required",
		checkbox: "checked readonly required",
		tab: "expanded haspopup posinset selected setsize",
		separator: "orientation valuemax valuemin valuenow valuetext",
		heading: "level",
		generic: "",
	};
	const implicit = (element: Element) => {
		const tag = element.tagName.toLowerCase();
		if (tag === "button") return "button";
		if (tag === "a" && element.hasAttribute("href")) return "link";
		if (tag === "textarea") return "textbox";
		if (tag === "input")
			return (element as HTMLInputElement).type === "checkbox"
				? "checkbox"
				: "textbox";
		if (/^h[1-6]$/.test(tag)) return "heading";
		if (["div", "span", "p"].includes(tag)) return "generic";
		return null;
	};
	for (const element of Array.from(document.querySelectorAll("body *"))) {
		if (!element.closest(input.roots)) continue;
		const role =
			element.getAttribute("role")?.split(" ")[0] ?? implicit(element);
		if (!role || !(role in allowed)) continue;
		const permitted = new Set(`${globals} ${allowed[role]}`.split(" "));
		for (const attribute of element.getAttributeNames())
			if (attribute.startsWith("aria-") && !permitted.has(attribute.slice(5)))
				found.push({
					rule: "aria-allowlist",
					target: `${element.tagName.toLowerCase()}[role=${role}]`,
					detail: `${attribute} is not allowed on role ${role}`,
				});
	}
	return found;
};
