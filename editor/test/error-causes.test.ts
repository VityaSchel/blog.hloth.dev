import { describe, expect, test } from "bun:test";
import { friendlyError } from "../../frontend/tools/postkit/media/errors";
import { Rejected } from "../../frontend/tools/postkit/media/progress";
import {
	ANIMATED_MESSAGE,
	misnamedMessage,
} from "../../frontend/tools/postkit/media/formats";
import { StepCeilingHit } from "../../frontend/tools/postkit/media/step-ceiling";
import {
	errorCause,
	isRetryable,
	type Failure,
} from "../src/media/error-causes";
import { DEAD_MESSAGE, NETWORK_MESSAGE } from "../src/media/protocol";

const server = (error: Error): Failure => friendlyError(error);

const IMAGEIO = server(
	new Error(
		"postkit: /Users/a/Library/Caches/postkit/hdr-pair exited 3\ncannot decode: /var/folders/x/upload.heic",
	),
);
const HEIC_LA = server(
	new Error(
		"postkit: magick -> avifenc failed (1/1)\nmagick: unable to load module 'heic.la'\nmagick: no decode delegate for this image format `x.heic'",
	),
);
const GAIN_MAP = server(
	new Error("postkit: gain map lost: a.avif headroom 1.2 stops, source 2.3000"),
);
const AVIFENC = server(
	new Error("postkit: avifenc exited 1\nERROR: Failed to encode image"),
);
const CEILING = server(new StepCeilingHit("avifenc", 180_000));
const REJECTED = server(new Rejected(ANIMATED_MESSAGE));
const MISNAMED = server(
	new Rejected(
		misnamedMessage(".heic"),
		"postkit: rejected upload.heic: exiftool reports text/plain",
	),
);
const DAMAGED = server(
	new Error("postkit: ffmpeg exited 183\nmoov atom not found"),
);
const MISSING = server(
	new Error("postkit: avifenc exited 127\nError: spawn avifenc ENOENT"),
);
const UNKNOWN = server(new Error("postkit: cwebp exited 2\nsomething odd"));

const DEAD = "The dev server stopped responding.";

const ROWS: [string, Failure, string, string, boolean][] = [
	[
		"ImageIO decode failure",
		IMAGEIO,
		"Couldn't read IMG_4512.heic",
		"macOS couldn't read this file. Export it as JPEG and try again.",
		false,
	],
	[
		"no decode delegate, heic.la",
		HEIC_LA,
		"Couldn't read IMG_4512.heic",
		"The converter couldn't read this file type.",
		false,
	],
	[
		"gain-map check failed",
		GAIN_MAP,
		"Couldn't keep the HDR gain map",
		"The re-encoded file lost its HDR data.",
		false,
	],
	[
		"avifenc non-zero exit",
		AVIFENC,
		"Couldn't encode IMG_4512.heic",
		"The AVIF encoder stopped with an error.",
		true,
	],
	[
		"step ceiling",
		CEILING,
		"Couldn't convert IMG_4512.heic",
		"The converter stopped responding.",
		true,
	],
	[
		"no poll answer for 60 s",
		{ message: DEAD_MESSAGE },
		"Couldn't upload IMG_4512.heic",
		DEAD,
		true,
	],
	[
		"network error",
		{ message: NETWORK_MESSAGE },
		"Couldn't upload IMG_4512.heic",
		DEAD,
		true,
	],
	[
		"5xx",
		{ message: "Internal Server Error", http: 500 },
		"Couldn't upload IMG_4512.heic",
		DEAD,
		true,
	],
	[
		"5xx carrying a deterministic flag",
		{ message: "x", retry: false, http: 503 },
		"Couldn't upload IMG_4512.heic",
		DEAD,
		true,
	],
	["Rejected", REJECTED, "Couldn't add IMG_4512.heic", ANIMATED_MESSAGE, false],
	[
		"a text file renamed .heic",
		MISNAMED,
		"Couldn't read IMG_4512.heic",
		misnamedMessage(".heic"),
		false,
	],
	[
		"a damaged file the server will not retry",
		DAMAGED,
		"Couldn't read IMG_4512.heic",
		DAMAGED.message,
		false,
	],
	[
		"a missing tool keeps the server's advice",
		MISSING,
		"Couldn't convert IMG_4512.heic",
		MISSING.message,
		true,
	],
	[
		"anything else",
		UNKNOWN,
		"Couldn't convert IMG_4512.heic",
		"The converter stopped with an error.",
		true,
	],
];

describe("error causes (K7)", () => {
	test.each(ROWS)("%s", (_, failure, title, cause, retryable) => {
		expect(errorCause(failure, "IMG_4512.heic")).toEqual({
			title,
			cause,
			retryable,
			actions: retryable
				? ["retry", "choose", "remove", "details"]
				: ["choose", "remove", "details"],
		});
		expect(isRetryable(failure)).toBe(retryable);
	});

	test("no cause names ImageMagick for HEIC or AVIF", () => {
		for (const name of ["IMG_4512.heic", "already-converted-photo.avif"])
			for (const [, failure] of ROWS)
				expect(errorCause(failure, name).cause).not.toMatch(/magick/i);
	});

	test("titles stay within 48 characters with the name cut to 24", () => {
		const name = `${"already-converted-photo-".repeat(4)}final.avif`;
		for (const [, failure] of ROWS) {
			const { title } = errorCause(failure, name);
			expect(title.length).toBeLessThanOrEqual(48);
			if (title.includes("…")) expect(title).toEndWith(".avif");
		}
		expect(errorCause(UNKNOWN, name).title).toBe(
			"Couldn't convert already-conv…-final.avif",
		);
	});

	test("no row offers Insert original", () => {
		for (const [, failure] of ROWS)
			expect(errorCause(failure, "a.jpg").actions).not.toContain(
				"insert-original",
			);
	});
});
