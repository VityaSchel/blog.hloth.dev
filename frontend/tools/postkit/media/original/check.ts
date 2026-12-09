import { buildTaggedOriginals } from "../fixtures/tagged-originals";
import { run } from "../toolchain";
import { verify } from "../verify";
import { ORIGINAL_RULES } from "./formats";
import { differences, pixelReport } from "./pixels";

const PERSONAL =
	/GPS|Serial|Owner|Artist|Copyright|Make|Model|DateTime|Creator|City|Location|Author|Comment|Software/;

const EMBEDDED_ENCODER = /^Doc[\d-]+:File:Comment$/;

export const personalTags = async (file: string) => {
	const { stdout } = await run([
		"exiftool",
		"-j",
		"-ee",
		"-G3:1",
		"-a",
		"-u",
		file,
	]);
	const record = JSON.parse(stdout)[0] as Record<string, unknown>;
	return Object.keys(record).filter(
		(key) =>
			PERSONAL.test(key) &&
			!/^(Doc[\d-]+:)?ICC[-_]/.test(key) &&
			!EMBEDDED_ENCODER.test(key),
	);
};

export const proveShipped = async (stored: string, copy: string) => {
	const [before, after] = await Promise.all([
		pixelReport(stored),
		pixelReport(copy),
	]);
	return {
		personal: await personalTags(copy),
		storedPersonal: await personalTags(stored),
		findings: (await verify(copy, ORIGINAL_RULES)).findings,
		differences: differences(before, after),
		after,
	};
};

if (import.meta.main) {
	const [command, ...args] = Bun.argv.slice(2);
	if (command === "seed")
		console.log(JSON.stringify(await buildTaggedOriginals(args[0])));
	else if (command === "prove")
		console.log(JSON.stringify(await proveShipped(args[0], args[1])));
	else
		throw new Error("usage: check.ts seed <directory> | prove <stored> <copy>");
}
