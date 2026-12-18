import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { runOrThrow } from "./toolchain";

const IMAGE = /\.(avif|webp|png|jpe?g)$/i;

const sharpDecodes = (file: string) => sharp(file).raw().toBuffer();

const avifDecodes = async (file: string) => {
	const scratch = await mkdtemp(path.join(tmpdir(), "postkit-decode-"));
	try {
		await runOrThrow(["avifdec", file, path.join(scratch, "check.png")]);
	} finally {
		await rm(scratch, { recursive: true, force: true });
	}
};

export const assertDecodes = async (files: string[], served = false) => {
	for (const file of files.filter((name) => IMAGE.test(name)))
		try {
			await (served && file.endsWith(".avif")
				? avifDecodes(file)
				: sharpDecodes(file));
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			throw new Error(
				`postkit: output does not decode: ${path.basename(file)}\n${reason}`,
			);
		}
};
