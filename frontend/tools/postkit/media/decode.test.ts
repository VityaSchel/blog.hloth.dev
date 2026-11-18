import { describe, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { assertDecodes } from "./decode";
import { runOrThrow } from "./toolchain";
import { friendlyError } from "./errors";
import { realPostFixture } from "../e2e/helpers/paths";

describe("output decode check", () => {
	test("a valid AVIF passes", async () => {
		await assertDecodes([path.join(realPostFixture, "banner.avif")]);
	});

	test("a truncated AVIF fails with a plain message and no retry", async () => {
		const directory = await mkdtemp(path.join(tmpdir(), "postkit-decode-"));
		try {
			const broken = path.join(directory, "broken.avif");
			const valid = await Bun.file(
				path.join(realPostFixture, "banner.avif"),
			).bytes();
			await writeFile(broken, valid.slice(0, Math.floor(valid.length / 3)));
			const error = await assertDecodes([broken]).catch(
				(reason: unknown) => reason,
			);
			expect(String(error)).toContain("output does not decode: broken.avif");
			const friendly = friendlyError(error);
			expect(friendly.message).toContain("didn't decode");
			expect(friendly.retry).toBe(false);
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});

	test("a 10-bit AVIF fails the site's transform but passes when served as is", async () => {
		const directory = await mkdtemp(path.join(tmpdir(), "postkit-decode-"));
		try {
			const png = path.join(directory, "deep.png");
			const avif = path.join(directory, "deep.avif");
			await runOrThrow([
				"magick",
				"-size",
				"64x48",
				"gradient:#2563eb-#f59e0b",
				"-depth",
				"16",
				png,
			]);
			await runOrThrow(["avifenc", "-d", "10", "-s", "8", png, avif]);
			expect(
				String(await assertDecodes([avif]).catch((e: unknown) => e)),
			).toContain("output does not decode");
			await assertDecodes([avif], true);
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	});

	test("non-image outputs are not decoded", async () => {
		await assertDecodes(["/nonexistent/clip.webm"]);
	});
});
