import { expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import type { MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import { visit } from "unist-util-visit";
import { parseMdx } from "../src/mdx-doc/processor";
import {
	literalSpan,
	quoteString,
	stringLiteral,
} from "../src/mdx-doc/string-literal";
import { literalValue } from "../src/host/literal";

const BLOG = fileURLToPath(
	new URL("../../frontend/src/content/blog", import.meta.url),
);

const literals = () =>
	readdirSync(BLOG).flatMap((slug) => {
		const file = path.join(BLOG, slug, "index.mdx");
		if (!existsSync(file)) return [];
		const found: { where: string; expression: string }[] = [];
		visit(parseMdx(readFileSync(file, "utf8")), (node) => {
			for (const attribute of (node as MdxJsxFlowElement).attributes ?? []) {
				const value = attribute.type === "mdxJsxAttribute" && attribute.value;
				if (value && typeof value === "object")
					found.push({
						where: `${slug} ${attribute.name}`,
						expression: value.value,
					});
			}
		});
		return found;
	});

test.skipIf(!existsSync(BLOG))(
	"every string-literal attribute in the real posts reads as MDX does and writes back to its exact bytes",
	() => {
		const strings = literals().flatMap(({ where, expression }) => {
			const literal = stringLiteral(expression);
			return literal ? [{ where, expression, literal }] : [];
		});
		expect(strings.length).toBeGreaterThan(0);
		for (const { where, expression, literal } of strings) {
			expect(literal.text, where).toBe(literalValue(expression) as string);
			expect(quoteString(literal.text, literal.quote), where).toBe(
				literalSpan(literal, expression),
			);
		}
	},
);
