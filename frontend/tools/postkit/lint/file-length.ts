import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOTS = [
	"src/editor",
	"tools/postkit",
	"../editor/src",
	"../editor/test",
	"../shared/src",
];
const LIMIT = 200;
const SKIP = new Set(["__screenshots__", "node_modules"]);
const EXTENSIONS = new Set([".ts", ".svelte", ".astro", ".css", ".mjs"]);

const walk = (directory: string): string[] =>
	readdirSync(directory).flatMap((entry) => {
		if (SKIP.has(entry)) return [];
		const full = path.join(directory, entry);
		if (statSync(full).isDirectory()) return walk(full);
		return EXTENSIONS.has(path.extname(entry)) &&
			!entry.endsWith(".generated.ts") &&
			!entry.startsWith("tmp-")
			? [full]
			: [];
	});

const offenders = ROOTS.flatMap(walk)
	.map((file) => ({
		file,
		lines: readFileSync(file, "utf8").split("\n").length,
	}))
	.filter(({ lines }) => lines > LIMIT);

for (const { file, lines } of offenders)
	console.error(`${file}: ${lines} lines (limit ${LIMIT})`);
if (offenders.length) process.exit(1);
console.log(`file-length: all files under ${LIMIT} lines`);
