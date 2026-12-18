import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkStringify from "remark-stringify";
import remarkMdx from "remark-mdx";
import remarkFrontmatter from "remark-frontmatter";
import remarkGfm from "remark-gfm";
import type { Options as StringifyOptions } from "remark-stringify";
import type { Root } from "mdast";
import { linkHandler } from "./link-markdown";

type StringifyMarkers = Pick<StringifyOptions, "emphasis" | "strong">;

const MDX_CANNOT_PARSE_AUTOLINKS = true;

export const stringifyOptions = {
	bullet: "-",
	emphasis: "_",
	strong: "*",
	fence: "`",
	fences: true,
	listItemIndent: "one",
	rule: "-",
	resourceLink: MDX_CANNOT_PARSE_AUTOLINKS,
	tightDefinitions: true,
	handlers: { link: linkHandler((text) => parseMdx(text)) },
} satisfies StringifyOptions;

const build = (options: StringifyOptions) =>
	unified()
		.use(remarkParse)
		.use(remarkFrontmatter, ["yaml"])
		.use(remarkGfm)
		.use(remarkMdx)
		.use(remarkStringify, options)
		.freeze();

const processor = build({ ...stringifyOptions });

const processors = new Map<string, typeof processor>();

const processorFor = (markers?: StringifyMarkers) => {
	if (!markers) return processor;
	const key = `${markers.emphasis}${markers.strong}`;
	let found = processors.get(key);
	if (!found) {
		found = build({ ...stringifyOptions, ...markers });
		processors.set(key, found);
	}
	return found;
};

export const parseMdx = (source: string): Root => processor.parse(source);

export const stringifyMdx = (tree: Root, markers?: StringifyMarkers): string =>
	processorFor(markers).stringify(tree);
