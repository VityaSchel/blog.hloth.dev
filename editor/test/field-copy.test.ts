import { describe, expect, test } from "bun:test";
import { componentSpec } from "blog.hloth.dev-shared/src/component-specs";
import {
	allFieldCopy,
	fieldCopy,
	missingValue,
	numericText,
	rangeError,
} from "../src/ui/inspector/fields/field-copy";

const prop = (component: string, name: string) =>
	componentSpec(component)!.props.find((entry) => entry.name === name)!;

describe("field copy", () => {
	test("every prop has a label and a placeholder or a description", () => {
		const rows = allFieldCopy();
		expect(rows.length).toBeGreaterThan(10);
		for (const { component, prop: spec, copy } of rows) {
			expect(copy.label, `${component}.${spec.name}`).toBeTruthy();
			expect(
				Boolean(copy.placeholder || copy.description),
				`${component}.${spec.name}`,
			).toBe(true);
		}
	});

	test("placeholders describe the value, never a click", () => {
		for (const { copy } of allFieldCopy())
			expect(copy.placeholder ?? "").not.toMatch(/\b(click|press|tap)\b/i);
	});

	test("the image alt explains itself and warns when empty", () => {
		expect(fieldCopy("Image", prop("Image", "alt"))).toEqual({
			label: "Alt text",
			description:
				"Describe what the image shows. Leave empty only for decorative images.",
			placeholder: "Describe what the image shows",
			emptyWarning: "Empty alt hides this image from screen readers.",
		});
	});

	test("switch descriptions state their consequences before they happen", () => {
		expect(fieldCopy("Image", prop("Image", "forceAlt")).description).toBe(
			"Prints the alt text under the image. Turns on Padded background.",
		);
		expect(fieldCopy("Video", prop("Video", "controls")).description).toBe(
			"Shown by default unless Autoplay is on.",
		);
		expect(fieldCopy("Video", prop("Video", "autoplay")).description).toBe(
			"Plays muted and loops.",
		);
	});

	test("the aspect ratio range comes from the spec, not a literal", () => {
		const ratio = prop("Embed", "ar");
		expect(fieldCopy("Embed", ratio).description).toBe(
			"Width ÷ height, 0.25 to 4. A ratio like 16/9 works.",
		);
		expect(fieldCopy("Embed", ratio).placeholder).toBe("1.78");
		expect(rangeError(ratio)).toBe("Use a value from 0.25 to 4");
	});

	test("a missing required value names what it blocks", () => {
		expect(missingValue("Embed", prop("Embed", "url"))).toBe(
			"Add a URL to render this embed",
		);
		expect(missingValue("RichLink", prop("RichLink", "url"))).toBe(
			"Add a URL to render this link",
		);
	});

	test.each([
		["16/9", "1.7778"],
		["1.5", "1.5"],
		[" 4 / 3 ", "1.3333"],
		["", ""],
		["wide", ""],
	])("numericText(%p) is %p", (text, expected) => {
		expect(numericText(text)).toBe(expected);
	});
});
