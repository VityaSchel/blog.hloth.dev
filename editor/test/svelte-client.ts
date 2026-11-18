import { plugin } from "bun";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { compile, compileModule } from "svelte/compiler";

type Exports = string | null | { [key: string]: Exports };

const conditions = ["svelte", "browser", "import", "default"];
const svelteRoot = path.dirname(
	Bun.resolveSync("svelte/package.json", import.meta.dir),
);
const clientEntry = path.join(svelteRoot, "src/index-client.js");
const clientSource =
	/[\\/]node_modules[\\/](svelte-sonner|runed|svelte-toolbelt|bits-ui|@lucide[\\/]svelte)[\\/].*\.(js|svelte)$|[\\/]src[\\/]lib[\\/]components[\\/]ui[\\/].*\.svelte$|[\\/]src[\\/]ui[\\/]primitives[\\/][\w.-]+\.(svelte|ts)$|[\\/]test[\\/][\w-]+-fixture\.svelte$/;
const bareImport = /(\bfrom\s*|\bimport\s*\(?\s*)(['"])([^'"./][^'"]*)\2/g;
const typescript = new Bun.Transpiler({ loader: "ts" });

const pick = (entry: Exports): string | null => {
	if (typeof entry === "string" || entry === null) return entry;
	for (const condition of conditions)
		if (condition in entry) {
			const found = pick(entry[condition]!);
			if (found) return found;
		}
	return null;
};

const packageRoot = (name: string, from: string) => {
	for (let folder = from; ; folder = path.dirname(folder)) {
		const candidate = path.join(folder, "node_modules", name);
		if (existsSync(path.join(candidate, "package.json"))) return candidate;
		if (path.dirname(folder) === folder) return null;
	}
};

const exported = (exports: Record<string, Exports>, subpath: string) => {
	if (subpath in exports) return pick(exports[subpath]!);
	for (const [pattern, entry] of Object.entries(exports)) {
		const [head, tail] = pattern.split("*");
		if (tail === undefined || !subpath.startsWith(head!)) continue;
		if (!subpath.endsWith(tail)) continue;
		const star = subpath.slice(head!.length, subpath.length - tail.length);
		return pick(entry)?.replace("*", star) ?? null;
	}
	return null;
};

const resolveClient = (specifier: string, importer: string) => {
	if (specifier === "svelte") return clientEntry;
	const parts = specifier.split("/");
	const name = specifier.startsWith("@")
		? parts.slice(0, 2).join("/")
		: parts[0]!;
	const root = packageRoot(name, path.dirname(importer));
	if (!root) return null;
	const manifest = JSON.parse(
		readFileSync(path.join(root, "package.json"), "utf8"),
	);
	if (!manifest.exports) return null;
	const subpath = `.${specifier.slice(name.length)}`;
	const target = exported(manifest.exports, subpath);
	return target ? path.join(root, target) : null;
};

export const clientModule = (specifier: string, from: string) =>
	import(resolveClient(specifier, from) ?? specifier);

const SUFFIX = ".postkit-client";
const relativeImport = /(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.\.?\/[^'"]+)\2/g;

const onDisk = (target: string) =>
	[target, `${target}.js`, `${target}.ts`].find(
		(candidate) => existsSync(candidate) && !statSync(candidate).isDirectory(),
	);

const isolated = (target: string) =>
	clientSource.test(target) && !target.endsWith(".ts")
		? `${target}${SUFFIX}`
		: target;

const rewrite = (code: string, importer: string) =>
	code
		.replace(
			bareImport,
			(all, head: string, quote: string, specifier: string) => {
				if (specifier.startsWith("svelte/")) return all;
				const found = resolveClient(specifier, importer);
				return found ? `${head}${quote}${isolated(found)}${quote}` : all;
			},
		)
		.replace(
			relativeImport,
			(all, head: string, quote: string, specifier: string) => {
				const target = onDisk(path.resolve(path.dirname(importer), specifier));
				const own = target ? isolated(target) : undefined;
				if (!own || own === target) return all;
				return `${head}${quote}${own}${quote}`;
			},
		);

const compiled = (filename: string) => {
	const source = readFileSync(filename, "utf8");
	if (filename.endsWith(".svelte"))
		return compile(source, { filename, generate: "client" }).js.code;
	if (/\.svelte\.[jt]s$/.test(filename))
		return compileModule(typescript.transformSync(source), {
			filename,
			generate: "client",
		}).js.code;
	if (filename.endsWith(".ts")) return typescript.transformSync(source);
	return source;
};

export const useSvelteClient = () =>
	plugin({
		name: "svelte-client",
		setup(build) {
			build.onLoad({ filter: clientSource }, ({ path: filename }) => ({
				contents: rewrite(compiled(filename), filename),
				loader: "js",
			}));
			build.onResolve({ filter: /\.postkit-client$/ }, (args) => ({
				path: args.path,
			}));
			build.onLoad({ filter: /\.postkit-client$/ }, ({ path: id }) => {
				const filename = id.slice(0, -SUFFIX.length);
				return {
					contents: rewrite(compiled(filename), filename),
					loader: "js",
				};
			});
		},
	});
