import type { APIRoute } from "astro";
import { createShikiHighlighter } from "@astrojs/markdown-remark/shiki";
import { CODE_THEMES } from "blog.hloth.dev-shared/src/code-themes";
import type { Element, Root, RootContent } from "hast";
import type {
	HighlightBlock,
	HighlightPayload,
	HighlightResult,
	HighlightResults,
	HighlightToken,
} from "blog.hloth.dev-editor/src/api";

export const prerender = false;

const highlighter = createShikiHighlighter({
	themes: CODE_THEMES,
});

const styleOf = (node: Element) => String(node.properties?.style ?? "");

const tokensOf = (root: Root): { pre: string; tokens: HighlightToken[] } => {
	const tokens: HighlightToken[] = [];
	let offset = 0;
	let pre = "";
	const walk = (node: RootContent | Root, style: string) => {
		if (node.type === "text") {
			if (style && node.value)
				tokens.push({ from: offset, to: offset + node.value.length, style });
			offset += node.value.length;
			return;
		}
		if (node.type !== "element" && node.type !== "root") return;
		const isPre = node.type === "element" && node.tagName === "pre";
		if (isPre) pre = styleOf(node);
		const own = node.type === "element" && !isPre ? styleOf(node) : "";
		for (const child of node.children) walk(child, own || style);
	};
	walk(root, "");
	return { pre, tokens };
};

export const POST: APIRoute = async ({ request }) => {
	const { blocks } = (await request.json()) as HighlightPayload;
	if (!Array.isArray(blocks))
		return Response.json({ status: "invalid" }, { status: 400 });
	const shiki = await highlighter;
	const languages = new Set(blocks.map((block) => block.lang ?? "plaintext"));
	for (const language of languages)
		await shiki.codeToHast("", language, {}).catch(() => undefined);
	const results = await Promise.all(
		blocks.map(async (block: HighlightBlock): Promise<HighlightResult> => {
			try {
				const hast = await shiki.codeToHast(
					block.code,
					block.lang ?? "plaintext",
					{},
				);
				return { key: block.key, ...tokensOf(hast) };
			} catch {
				return { key: block.key, pre: "", tokens: [] };
			}
		}),
	);
	return Response.json({ results } satisfies HighlightResults);
};
