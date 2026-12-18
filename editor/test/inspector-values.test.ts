import { describe, expect, test } from "bun:test";
import { componentSpec } from "blog.hloth.dev-shared/src/component-specs";
import type { JsxAttribute } from "../src/mdx-doc/attributes";
import {
	fallbackFor,
	headroomFor,
	isOn,
	namedAttribute,
} from "../src/ui/inspector/inspector-values";

const props = (name: string) => componentSpec(name)!.props;
const prop = (component: string, name: string) =>
	props(component).find((entry) => entry.name === name)!;
const reads = (stops: number | null | undefined, rendered: number | null) => ({
	stops: () => stops,
	rendered: () => rendered,
});

describe("inspector values", () => {
	test("namedAttribute skips spreads", () => {
		const alt = { kind: "string", name: "alt", value: "A cat" } as const;
		const attributes: JsxAttribute[] = [{ kind: "spread", value: "rest" }, alt];
		expect(namedAttribute(attributes, "alt")).toEqual(alt);
		expect(namedAttribute(attributes, "rest")).toBeUndefined();
	});

	test.each<[string, JsxAttribute[], boolean]>([
		["a bare attribute", [{ kind: "boolean", name: "autoplay" }], true],
		[
			"{true}",
			[{ kind: "expression", name: "autoplay", value: " true " }],
			true,
		],
		[
			"{false}",
			[{ kind: "expression", name: "autoplay", value: "false" }],
			false,
		],
		["absent, no fallback", [], false],
	])("isOn reads %s", (_name, attributes, expected) =>
		expect(isOn(attributes, props("Video"), "autoplay")).toBe(expected),
	);

	test('{ not: "autoplay" }: controls default on without autoplay', () => {
		const video = props("Video");
		const controls = prop("Video", "controls");
		expect(fallbackFor([], video, controls)).toBe(true);
		expect(isOn([], video, "controls")).toBe(true);
	});

	test('{ not: "autoplay" }: controls default off with autoplay', () => {
		const video = props("Video");
		const autoplay: JsxAttribute[] = [{ kind: "boolean", name: "autoplay" }];
		expect(fallbackFor(autoplay, video, prop("Video", "controls"))).toBe(false);
		expect(isOn(autoplay, video, "controls")).toBe(false);
	});

	test("an explicit value wins over the fallback", () =>
		expect(
			isOn(
				[
					{ kind: "boolean", name: "autoplay" },
					{ kind: "expression", name: "controls", value: "true" },
				],
				props("Video"),
				"controls",
			),
		).toBe(true));

	test("fallbackFor is false for non-boolean props and unknown names", () => {
		expect(fallbackFor([], props("Image"), prop("Image", "alt"))).toBe(false);
		expect(fallbackFor([], props("Image"), undefined)).toBe(false);
	});

	const src = prop("Image", "src");
	const image: JsxAttribute[] = [
		{ kind: "expression", name: "src", value: "imgA" },
	];

	test("headroomFor prefers the rendered picture on a single-asset component", () =>
		expect(headroomFor(image, props("Image"), src, reads(2, 3.5))).toBe(3.5));

	test("headroomFor falls back to the uploaded stops", () =>
		expect(headroomFor(image, props("Image"), src, reads(2, null))).toBe(2));

	test("headroomFor is null when the upload says SDR", () =>
		expect(headroomFor(image, props("Image"), src, reads(null, 3))).toBeNull());

	test("headroomFor is null for non-image props", () =>
		expect(
			headroomFor(image, props("Image"), prop("Image", "alt"), reads(2, 3)),
		).toBeNull());

	test("headroomFor is null when nothing is known", () =>
		expect(
			headroomFor([], props("Image"), src, reads(undefined, null)),
		).toBeNull());
});
