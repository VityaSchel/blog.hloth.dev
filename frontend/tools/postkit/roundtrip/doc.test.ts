import { describe, expect, test } from "bun:test";
import {
	parseMdx,
	stringifyMdx,
} from "blog.hloth.dev-editor/src/mdx-doc/processor";
import { docFromMdast } from "blog.hloth.dev-editor/src/mdx-doc/from-mdast";
import { mdastFromDoc } from "blog.hloth.dev-editor/src/mdx-doc/to-mdast";
import {
	createBaseline,
	docFromBaseline,
	serializeDoc,
} from "blog.hloth.dev-editor/src/mdx-doc/serialize";
import { posts } from "../corpus";
import { payloadOf } from "./payload";

describe.each(posts().map((post) => [post.slug, post] as const))(
	"%s through the editor document",
	(_slug, post) => {
		const original = parseMdx(post.source);
		const { declarations } = createBaseline(post.source);
		const serialized = [
			stringifyMdx(mdastFromDoc(docFromMdast(original, post.source))),
			...declarations.imports.values(),
			...declarations.definitions.values(),
		].join("\n\n");

		test("survives as parseable MDX", () => {
			expect(() => parseMdx(serialized)).not.toThrow();
		});

		test("preserves prose", () => {
			expect(payloadOf(parseMdx(serialized)).prose).toEqual(
				payloadOf(original).prose,
			);
		});

		test("preserves component attributes", () => {
			expect(payloadOf(parseMdx(serialized)).attributes).toEqual(
				payloadOf(original).attributes,
			);
		});

		test("serializes byte-identically when unedited", () => {
			const baseline = createBaseline(post.source);
			expect(serializeDoc(docFromBaseline(baseline), baseline)).toBe(
				post.source,
			);
		});
	},
);
