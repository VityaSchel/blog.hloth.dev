import { describe, expect, test } from "bun:test";
import type { Plugin, ResolvedConfig } from "vite";
import {
	pinnedCssHash,
	rootRelative,
	svelteHashPin,
} from "../../../src/editor/server/svelte-hash";

const ROOT = "/private/var/folders/x/T/postkit-e2e-a/frontend";
const FILE = "src/components/ui/IsolatedIframe.svelte";

describe("svelte css hash pin", () => {
	test("matches vite-plugin-svelte's dev hash for a root file", () => {
		expect(pinnedCssHash(ROOT, ROOT)({ filename: FILE })).toBe(
			"s-ZYr5VnV7nFKb",
		);
		expect(pinnedCssHash(ROOT, "/")({ filename: `${ROOT}/${FILE}` })).toBe(
			"s-ZYr5VnV7nFKb",
		);
	});

	test("treats /var and /private/var as the same root", () => {
		const bare = ROOT.slice("/private".length);
		expect(rootRelative(ROOT, `${bare}/${FILE}`, "/")).toBe(`/${FILE}`);
		expect(rootRelative(bare, `${ROOT}/${FILE}`, "/")).toBe(`/${FILE}`);
	});

	test("keeps a file outside the root absolute", () => {
		expect(rootRelative(ROOT, "/Users/a/editor/src/X.svelte", "/")).toBe(
			"/Users/a/editor/src/X.svelte",
		);
	});

	const resolve = (hmr: boolean) => {
		const options = {
			root: ROOT,
			emitCss: true,
			compilerOptions: { hmr } as {
				hmr: boolean;
				cssHash?: (input: { filename?: string }) => string;
			},
		};
		const svelte = { name: "vite-plugin-svelte", api: { options } };
		const pin = svelteHashPin() as Plugin & {
			configResolved: (config: ResolvedConfig) => void;
		};
		pin.configResolved({ plugins: [svelte, pin] } as never);
		return options.compilerOptions;
	};

	test("pins the hash only once a server has switched svelte's hmr off", () => {
		expect(resolve(true).cssHash).toBeUndefined();
		expect(resolve(false).cssHash?.({ filename: `${ROOT}/${FILE}` })).toBe(
			"s-ZYr5VnV7nFKb",
		);
	});
});
