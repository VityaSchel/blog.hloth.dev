import { describe, expect, test } from "bun:test";
import {
	parseMdx,
	stringifyMdx,
} from "blog.hloth.dev-editor/src/mdx-doc/processor";
import { posts } from "../corpus";
import { payloadOf } from "./payload";

const corpus = posts();

test("corpus is not empty", () => {
	expect(corpus.length).toBeGreaterThan(0);
});

describe.each(corpus.map((post) => [post.slug, post] as const))(
	"%s",
	(_slug, post) => {
		const tree = parseMdx(post.source);
		const serialized = stringifyMdx(tree);

		test("serializer output parses as MDX", () => {
			expect(() => parseMdx(serialized)).not.toThrow();
		});

		test("round trip preserves prose", () => {
			expect(payloadOf(parseMdx(serialized)).prose).toEqual(
				payloadOf(tree).prose,
			);
		});

		test("round trip preserves component attributes", () => {
			expect(payloadOf(parseMdx(serialized)).attributes).toEqual(
				payloadOf(tree).attributes,
			);
		});
	},
);
