import { createHash } from "node:crypto";
import path from "node:path";
import { normalizePath, type Plugin } from "vite";

type CssHashInput = { filename?: string };

type SvelteOptions = {
	root: string;
	emitCss?: boolean;
	compilerOptions: {
		cssHash?: (input: CssHashInput) => string;
	};
};

type SveltePlugin = Plugin & { api?: { options?: SvelteOptions } };

const SAFE: Record<string, string> = { "+": "-", "/": "_", "=": "" };

export const safeBase64Hash = (input: string) =>
	createHash("md5")
		.update(input)
		.digest("base64")
		.replace(/[+/=]/g, (character) => SAFE[character])
		.slice(0, 12);

const PRIVATE = "/private";

const rootVariants = (root: string) =>
	root.startsWith(`${PRIVATE}/`)
		? [root, root.slice(PRIVATE.length)]
		: [root, `${PRIVATE}${root}`];

export const rootRelative = (root: string, filename: string, cwd: string) => {
	const file = normalizePath(path.resolve(cwd, filename));
	const prefix = rootVariants(normalizePath(root)).find((variant) =>
		file.startsWith(`${variant}/`),
	);
	return prefix ? file.slice(prefix.length) : file;
};

export const pinnedCssHash =
	(root: string, cwd = process.cwd()) =>
	({ filename = "" }: CssHashInput) =>
		`s-${safeBase64Hash(rootRelative(root, filename, cwd))}`;

const svelteOptions = (plugins: readonly Plugin[]) =>
	plugins
		.filter(({ name }) => name.startsWith("vite-plugin-svelte"))
		.map((plugin) => (plugin as SveltePlugin).api?.options)
		.find(Boolean);

export const svelteHashPin = (): Plugin => ({
	name: "postkit-svelte-hash-pin",
	enforce: "post",
	configResolved(config) {
		const options = svelteOptions(config.plugins);
		if (!options?.emitCss) return;
		options.compilerOptions.cssHash = pinnedCssHash(options.root);
	},
});
