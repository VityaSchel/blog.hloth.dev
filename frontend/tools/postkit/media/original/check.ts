import { buildTaggedOriginals } from "../fixtures/tagged-originals";
import { differences, pixelReport } from "./pixels";
import { residueOf } from "./residue";

export const proveShipped = async (stored: string, copy: string) => {
	const [before, after] = await Promise.all([
		pixelReport(stored),
		pixelReport(copy),
	]);
	return {
		stored: await residueOf(stored),
		residue: await residueOf(copy),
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
