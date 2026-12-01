import { describe, expect, test } from "bun:test";
import { componentSpec } from "blog.hloth.dev-shared/src/component-specs";
import { hasSettings } from "../src/mdx-doc/schema";
import { fieldCopy } from "../src/ui/inspector/fields/field-copy";

const captionOf = (name: string) =>
	componentSpec(name)?.props.find((prop) => prop.name === "caption");

describe("album captions", () => {
	test("a carousel takes the gallery's caption prop", () => {
		expect(captionOf("Carousel")).toEqual({
			kind: "string",
			name: "caption",
			label: "Caption",
		});
		expect(captionOf("Carousel")).toEqual(captionOf("Gallery"));
	});

	test("the caption field says where the caption shows", () => {
		for (const [name, block] of [
			["Carousel", "carousel"],
			["Gallery", "gallery"],
		])
			expect(fieldCopy(name, captionOf(name)!)).toEqual({
				label: "Caption",
				description: `Shown under the ${block}.`,
				placeholder: "Optional caption",
			});
	});

	test("a carousel still opens its settings", () => {
		expect(hasSettings(componentSpec("Carousel"))).toBe(true);
	});
});
