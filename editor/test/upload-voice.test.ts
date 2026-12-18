import { describe, expect, test } from "bun:test";
import { batchVoice, type Urgency } from "../src/media/upload-voice";
import type { UploadState } from "../src/media/machine";

const done: UploadState = {
	phase: "done",
	result: { status: "ok", files: ["a.avif"], identifiers: ["a"] },
};

const voice = (total: number) => {
	const said: [string, Urgency][] = [];
	let time = 0;
	const speak = batchVoice(
		total,
		(text, urgency) => said.push([text, urgency]),
		() => time,
	);
	return { said, speak, at: (ms: number) => (time = ms) };
};

describe("upload announcements (R11)", () => {
	test("a batch says its size, its progress at most every 5 s and its end", () => {
		const { said, speak, at } = voice(10);
		at(1000);
		speak(0, done, "a.jpg");
		at(5000);
		speak(1, done, "b.jpg");
		speak(2, done, "c.jpg");
		at(9000);
		speak(3, done, "d.jpg");
		at(11_000);
		for (let index = 4; index < 10; index += 1) speak(index, done, "e.jpg");
		expect(said).toEqual([
			["Uploading 10 files", "polite"],
			["Uploaded 2 of 10", "polite"],
			["Uploaded 5 of 10", "polite"],
			["Added 10 images", "polite"],
		]);
	});

	test("each failure is one assertive message with the cause title", () => {
		const { said, speak } = voice(2);
		speak(
			0,
			{ phase: "failed", message: "x", detail: "no decode delegate" },
			"IMG_4512.heic",
		);
		speak(1, done, "b.jpg");
		expect(said).toEqual([
			["Uploading 2 files", "polite"],
			["Couldn't read IMG_4512.heic", "assertive"],
			["Added 1 image", "polite"],
		]);
	});

	test("a canceled batch ends without an Added line", () => {
		const { said, speak } = voice(1);
		speak(0, { phase: "canceled" }, "a.jpg");
		expect(said).toEqual([["Uploading 1 file", "polite"]]);
	});
});
