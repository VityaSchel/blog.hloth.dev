import { describe, expect, test } from "bun:test";
import "./dom";
import { ACCEPT, naturalOrder, pickFile, pickFiles } from "../src/media/client";

const named = (...names: string[]) => names.map((name) => ({ name }));
const tokens = (accept: string) => new Set(accept.split(","));

const pickWith = async (
	pick: () => Promise<File[] | File | null>,
	names: string[],
) => {
	let input: HTMLInputElement | undefined;
	const create = document.createElement.bind(document);
	document.createElement = ((tag: string) => {
		const element = create(tag);
		if (tag === "input") input = element as HTMLInputElement;
		return element;
	}) as typeof document.createElement;
	const original = HTMLInputElement.prototype.click;
	HTMLInputElement.prototype.click = function (this: HTMLInputElement) {
		const files = names.map((name) => new File(["x"], name));
		Object.defineProperty(this, "files", { value: files });
		queueMicrotask(() => this.onchange?.(new Event("change")));
	};
	try {
		const result = await pick();
		return { result, input: input! };
	} finally {
		document.createElement = create;
		HTMLInputElement.prototype.click = original;
	}
};

describe("pick order", () => {
	test.each([
		[
			["img10", "img2", "img1"],
			["img1", "img2", "img10"],
		],
		[
			["IMG_10.HEIC", "IMG_2.HEIC", "IMG_1.HEIC"],
			["IMG_1.HEIC", "IMG_2.HEIC", "IMG_10.HEIC"],
		],
		[
			["b.jpg", "a10.png", "a9.png", "A1.png"],
			["A1.png", "a9.png", "a10.png", "b.jpg"],
		],
		[
			["photo 2.jpg", "photo 10.jpg", "photo.jpg"],
			["photo 2.jpg", "photo 10.jpg", "photo.jpg"],
		],
	])("%j sorts to %j", (names, sorted) => {
		expect(naturalOrder(named(...names)).map(({ name }) => name)).toEqual(
			sorted,
		);
	});

	test("sorting leaves the input untouched", () => {
		const files = named("b", "a");
		naturalOrder(files);
		expect(files.map(({ name }) => name)).toEqual(["b", "a"]);
	});
});

describe("ACCEPT", () => {
	test("media and video take .mov, images take HEIC and AVIF", () => {
		expect(tokens(ACCEPT.media)).toEqual(
			new Set(["image/*", ".heic", ".heif", ".avif", "video/*", ".mov"]),
		);
		expect(tokens(ACCEPT.video)).toEqual(new Set(["video/*", ".mov"]));
		expect(tokens(ACCEPT.image)).toEqual(
			new Set(["image/*", ".heic", ".heif", ".avif"]),
		);
	});
});

describe("pickFiles", () => {
	test("sets accept and multiple, and returns files in natural order", async () => {
		const { result, input } = await pickWith(
			() => pickFiles({ accept: ACCEPT.media, multiple: true }),
			["img10.jpg", "img2.jpg", "img1.mov"],
		);
		expect(input.accept).toBe(ACCEPT.media);
		expect(input.multiple).toBe(true);
		expect((result as File[]).map(({ name }) => name)).toEqual([
			"img1.mov",
			"img2.jpg",
			"img10.jpg",
		]);
	});

	test("a single pick is not multiple", async () => {
		const { result, input } = await pickWith(
			() => pickFile(ACCEPT.video),
			["clip.mov"],
		);
		expect(input.multiple).toBe(false);
		expect(input.accept).toBe(ACCEPT.video);
		expect((result as File).name).toBe("clip.mov");
	});

	test("the older accept string form still works", async () => {
		const { input } = await pickWith(() => pickFiles(ACCEPT.image, false), []);
		expect(input.multiple).toBe(false);
		expect(input.accept).toBe(ACCEPT.image);
	});
});
