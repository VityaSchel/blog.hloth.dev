import { readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { e2eRoutesLeaked, editorPathsIn } from "./build-routes";

const ROOT = "dist-new";
const FORBIDDEN = [
	"data-bits",
	"postkit",
	"_editor/e2e",
	"e2e-reset",
	"_editor/gallery",
	"__gallery",
	"data-gallery",
];
const EXTENSIONS = new Set([".html", ".js", ".css", ".json", ".xml", ".txt"]);

const walk = (directory: string): string[] =>
	readdirSync(directory).flatMap((entry) => {
		const full = path.join(directory, entry);
		if (statSync(full).isDirectory()) return walk(full);
		return EXTENSIONS.has(path.extname(entry)) ? [full] : [];
	});

const offenders = walk(ROOT).flatMap((file) => {
	const source = readFileSync(file, "utf8");
	const found = FORBIDDEN.filter((needle) => source.includes(needle));
	return found.length ? [{ file, found }] : [];
});

for (const { file, found } of offenders)
	console.error(`${file}: contains ${found.join(", ")}`);
const routes = e2eRoutesLeaked();
for (const leak of routes)
	console.error(`editor route outside dev e2e: ${leak}`);
const paths = editorPathsIn(ROOT);
for (const file of paths) console.error(`${file}: editor route in the build`);
if (offenders.length || routes.length || paths.length) process.exit(1);
rmSync(ROOT, { recursive: true, force: true });
console.log(
	`build-check: no editor code, editor routes, gallery or e2e reset route in ${ROOT} (removed after the check)`,
);
