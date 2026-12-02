import * as cheerio from "cheerio";

const PHRASING = new Set([
	"a",
	"abbr",
	"b",
	"button",
	"code",
	"em",
	"i",
	"kbd",
	"label",
	"mark",
	"small",
	"span",
	"strong",
	"sub",
	"sup",
	"time",
]);

const HYDRATION_ATTRIBUTES = [
	"component-url",
	"component-export",
	"renderer-url",
	"client",
	"opts",
	"props",
	"ssr",
	"uid",
	"await-children",
	"before-hydration-url",
	"server-render-time",
];

export const sanitizeFragment = (html: string): string => {
	const $ = cheerio.load(html, null, false);
	$('a[aria-label="Link to heading"]')
		.parent(":is(h1, h2, h3, h4, h5, h6)")
		.attr("data-postkit-anchor", "");
	$(
		'script, style, template[data-astro-template], :is(h1, h2, h3, h4, h5, h6) a[aria-label="Link to heading"]',
	).remove();
	$("astro-island").each((_, element) => {
		for (const name of HYDRATION_ATTRIBUTES) $(element).removeAttr(name);
		$(element).replaceWith(`<div data-island>${$(element).html() ?? ""}</div>`);
	});
	$("astro-slot").each((_, element) => {
		$(element).replaceWith($(element).html() ?? "");
	});
	$.root()
		.find("*")
		.addBack()
		.contents()
		.filter((_, node) => node.type === "comment")
		.remove();
	$("*").each((_, element) => {
		if (element.type !== "tag") return;
		for (const name of Object.keys(element.attribs))
			if (name.startsWith("data-astro-source-")) $(element).removeAttr(name);
	});
	$("*")
		.contents()
		.filter((_, node) => node.type === "text" && !/\S/.test(node.data))
		.filter((_, node) => {
			const siblings = [node.prev, node.next] as ({
				type: string;
				name?: string;
			} | null)[];
			return !siblings.every(
				(sibling) =>
					sibling?.type === "tag" && PHRASING.has(sibling.name ?? ""),
			);
		})
		.remove();
	$("a[href]").each((_, element) => {
		$(element).attr("data-href", $(element).attr("href"));
		$(element).removeAttr("href").removeAttr("target");
	});
	$("img").attr("draggable", "false");
	$("details").attr("inert", "");
	$("img.ph").removeClass("ph");
	return $.html().trim();
};
