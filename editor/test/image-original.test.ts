import { describe, expect, test } from "bun:test";
import { componentSpec } from "blog.hloth.dev-shared/src/component-specs";
import { fieldCopy } from "../src/ui/inspector/fields/field-copy";
import {
	factsLine,
	originalDescription,
	type OriginalFacts,
} from "../src/media/original-client";

const JPEG: OriginalFacts = {
	name: "a47d9fb733594a52-upload.jpg",
	format: "JPEG",
	bytes: 3_565_158,
	width: 4032,
	height: 3024,
	downloads: false,
};
const HEIC: OriginalFacts = {
	...JPEG,
	name: "a47d9fb733594a52-original.heic",
	format: "HEIC",
	downloads: true,
};

describe("the Image spec offers its original", () => {
	const original = componentSpec("Image")!.props.at(-1)!;

	test("as its own kind after the switches", () => {
		expect(original).toEqual({
			kind: "original",
			name: "original",
			label: "Open original on click",
		});
	});

	test("with copy that says what the reader gets", () => {
		expect(fieldCopy("Image", original).description).toBe(
			"Clicking the image opens the upload at full quality, without its metadata.",
		);
	});
});

describe("the switch's hint", () => {
	test("names the format, size and dimensions", () => {
		expect(factsLine(JPEG)).toBe("JPEG · 4032\u00a0×\u00a03024 · 3.4\u00a0MB");
		expect(factsLine({ ...JPEG, width: null, height: null })).toBe(
			"JPEG · 3.4\u00a0MB",
		);
	});

	test("off with a stored upload says what turning it on links", () => {
		expect(
			originalDescription({
				on: false,
				busy: false,
				info: { stored: JPEG, shipped: null },
			}),
		).toBe(
			"Links the uploaded JPEG · 4032\u00a0×\u00a03024 · 3.4\u00a0MB, without its metadata.",
		);
	});

	test("on describes the copy next to the post, and warns about downloads", () => {
		expect(
			originalDescription({
				on: true,
				busy: false,
				info: { stored: JPEG, shipped: HEIC },
			}),
		).toBe(
			"Opens HEIC · 4032\u00a0×\u00a03024 · 3.4\u00a0MB. Most browsers download this format.",
		);
	});

	test("without a stored upload asks for the file", () => {
		expect(
			originalDescription({
				on: false,
				busy: false,
				info: { stored: null, shipped: null },
			}),
		).toBe("No stored upload for this image. Choose the original file.");
	});

	test("while copying says so", () => {
		expect(originalDescription({ on: false, busy: true, info: null })).toBe(
			"Copying the original without its metadata…",
		);
	});
});
