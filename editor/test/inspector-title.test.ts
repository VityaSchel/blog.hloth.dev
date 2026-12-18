import { describe, expect, test } from "bun:test";
import type { Node as PmNode } from "prosemirror-model";
import { componentSpec } from "blog.hloth.dev-shared/src/component-specs";
import { jsxAttributes } from "../src/mdx-doc/attributes";
import {
	countLabel,
	inspectorTitle,
	titleText,
} from "../src/ui/inspector/inspector-title";
import { docOf } from "./doc-fixture";

const first = (source: string, name: string) => {
	let found: PmNode | null = null;
	docOf(source).descendants((node) => {
		if (!found && node.attrs.name === name) found = node;
		return !found;
	});
	return found! as PmNode;
};

const title = (source: string, name: string, file: string | null = null) => {
	const node = first(source, name);
	return titleText(
		inspectorTitle(componentSpec(name)!, node, jsxAttributes(node), file),
	);
};

describe("inspector title: the label plus the instance name", () => {
	test("a carousel counts its items", () =>
		expect(
			title(
				'<Carousel>\n\t<Image src="a.avif" alt="" />\n\t<Image src="b.avif" alt="" />\n\t<Image src="c.avif" alt="" />\n</Carousel>',
				"Carousel",
			),
		).toBe("Carousel · 3 items"));

	test("a gallery shows its item count", () =>
		expect(
			title(
				'<Gallery>\n\t<Image src="a.avif" alt="" />\n</Gallery>',
				"Gallery",
			),
		).toBe("Gallery · 1 item"));

	test("one item is singular", () => expect(countLabel(1)).toBe("1 item"));

	test("an embed names its host without www", () =>
		expect(
			title(
				'<Embed url="https://www.youtube.com/watch?v=dQw4w9WgXcQ" />',
				"Embed",
			),
		).toBe("Embed · youtube.com"));

	test("an embed with no URL is just the label", () =>
		expect(title('<Embed url="" />', "Embed")).toBe("Embed"));

	test("an image names its file", () =>
		expect(
			title(
				'<Image src="x.avif" alt="A cat">\n\tCaption\n</Image>',
				"Image",
				"f0a77f269fae089b.avif",
			),
		).toBe("Image · f0a77f269fae089b.avif"));

	test("an image with no file yet is just the label", () =>
		expect(title('<Image alt="" />', "Image")).toBe("Image"));

	test("a callout has no instance name", () =>
		expect(title("<Callout>\n\tHello\n</Callout>", "Callout")).toBe("Callout"));
});
