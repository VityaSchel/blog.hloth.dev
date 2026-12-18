import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOTS = ["../editor/src/ui", "../editor/src/header"];
const RAW = /<(button|input|select|textarea)[\s/>]/g;

const offenders = ROOTS.flatMap((root) =>
	readdirSync(root)
		.filter((entry) => entry.endsWith(".svelte"))
		.map((entry) => path.join(root, entry)),
).flatMap((file) =>
	readFileSync(file, "utf8")
		.split("\n")
		.flatMap((line, index) =>
			[...line.matchAll(RAW)].map(
				(match) => `${file}:${index + 1}: raw <${match[1]}>`,
			),
		),
);

for (const offender of offenders) console.error(offender);
if (offenders.length) process.exit(1);
console.log("raw-controls: every control under ui/ and header/ is a primitive");
