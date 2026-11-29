export type Shape = {
	tag: string;
	attributes: Record<string, string>;
	box: [number, number];
	at?: [number, number];
	scroll?: [number, number];
	style: Record<string, string>;
	children: (Shape | string)[];
};

export type Surface = { root: string; items: string; after?: string };

type CollectArgs = Surface & { properties: string[] };

export const collect = ({ root, items, after, properties }: CollectArgs) => {
	const SKIP =
		'script, style, template, .ProseMirror-trailingBreak, .ProseMirror-separator, .ProseMirror-widget, .ProseMirror-gapcursor, [data-postkit-handle], [data-component="Gallery"] > [data-postkit-slot], .postkit-placeholder, .postkit-code-chip, section.footnotes, [data-footnote], a[aria-label="Link to heading"], .postkit-heading-gap, .is-blank, .full-bleed.postkit-component:has(.is-blank):not(:has(.postkit-component:not(.is-blank))), .full-bleed:not(:has(*))';
	const UNWRAP =
		"astro-island, astro-slot, astro-static-slot, [data-island], [data-postkit-one-line] > p:only-child, [data-postkit-fragment], [data-postkit-tight], [data-postkit-inline-slot]";
	const DROP =
		/^(data-postkit|data-component$|contenteditable$|draggable$|data-pm-slot$|data-island$|spellcheck$|target$|data-blank$|data-error$|translate$)/;
	const HMR_STAMP = /\?t=\d+(?=$|[\s,#])/g;
	const OWN_CLASS =
		/^(postkit-|ProseMirror|is-(selected|pending|failed|blank)$|ph$|select-none$|pointer-events-none$)/;
	const attributesOf = (element: Element) => {
		const result: Record<string, string> = {};
		for (const { name, value } of Array.from(element.attributes)) {
			if (DROP.test(name) || (name === "tabindex" && element.tagName === "PRE"))
				continue;
			if (name === "class") {
				const kept = value.split(/\s+/).filter((c) => c && !OWN_CLASS.test(c));
				if (kept.length) result.class = kept.sort().join(" ");
			} else if (name === "style") {
				const site = value
					.replace(/\s*([:;])\s*/g, "$1")
					.split(";")
					.filter((rule) => rule && !rule.startsWith("--postkit-"))
					.join(";");
				if (site) result.style = site;
			} else
				result[name === "data-href" ? "href" : name] = value.replace(
					HMR_STAMP,
					"",
				);
		}
		return result;
	};
	const hidden = (element: Element) =>
		getComputedStyle(element).display === "none";
	const codeText = (element: Element) => [
		(element.textContent ?? "").replace(/\s+/g, " ").trim(),
	];
	const walk = (element: Element): (Shape | string)[] => {
		if (element.matches(SKIP) || hidden(element)) return [];
		if (element.matches(".postkit-glyph, [data-postkit-glyph]"))
			return [element.textContent ?? ""];
		const nodes = Array.from(element.childNodes);
		const children = element.matches("pre")
			? codeText(element)
			: nodes
					.flatMap((child): (Shape | string)[] => {
						if (child.nodeType === Node.TEXT_NODE) {
							const text = (child.textContent ?? "").replace(/\s+/g, " ");
							return text.trim() ? [text] : [];
						}
						return child instanceof Element ? walk(child) : [];
					})
					.reduce<(Shape | string)[]>((merged, child) => {
						const last = merged.at(-1);
						if (typeof child === "string" && typeof last === "string")
							merged[merged.length - 1] = `${last}${child}`.replace(
								/\s+/g,
								" ",
							);
						else merged.push(child);
						return merged;
					}, []);
		if (element.matches(UNWRAP)) return children;
		if (element.tagName === "P" && !children.length) return [];
		const computed = getComputedStyle(element);
		const box = element.getBoundingClientRect();
		return [
			{
				tag: element.tagName.toLowerCase(),
				attributes: attributesOf(element),
				box: [Math.round(box.width), Math.round(box.height)],
				at: [Math.round(box.left), Math.round(box.top)],
				scroll: [Math.round(element.scrollLeft), Math.round(element.scrollTop)],
				style: Object.fromEntries(
					properties.map((name) => [name, computed.getPropertyValue(name)]),
				),
				children,
			},
		];
	};
	const scope = document.querySelector(root);
	if (!scope) throw new Error(`no ${root}`);
	const all = Array.from(scope.querySelectorAll(items));
	const start = after
		? all.findIndex((element) => element.textContent?.trim() === after) + 1
		: 0;
	if (after && start === 0) throw new Error(`no "${after}" in ${root}`);
	return all.slice(start).flatMap(walk);
};
