// @ts-check

import path from "path";
import { fileURLToPath } from "url";
import { defineConfig, envField } from "astro/config";
import { unified } from "@astrojs/markdown-remark";
import svelte from "@astrojs/svelte";
import mdx from "@astrojs/mdx";
import tailwindcss from "@tailwindcss/vite";
import rehypeSlug from "rehype-slug";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import { rehypeHeadingGroup } from "./src/plugins/rehype-heading-group.js";
import { rehypeStyledHrs } from "./src/plugins/rehype-styled-hrs.js";
import { rehypeHeadlessTables } from "./src/plugins/rehype-headless-tables.js";
import { rehypeTableScroll } from "./src/plugins/rehype-table-scroll.js";
import { remarkStyledHrs } from "./src/plugins/remark-styled-hrs.js";
import rehypeExternalLinks from "rehype-external-links";
import serviceWorker from "./src/plugins/astro-sw.js";
import { editor } from "./src/editor/integration.ts";
import { CODE_THEMES } from "blog.hloth.dev-shared/src/code-themes";
import {
	astroBuildCache,
	astroBuildCacheDir,
} from "./src/lib/cache/astro-build-cache";
import { astroBrotli } from "./src/lib/precompress/astro-brotli";

const __dirname = path.dirname(fileURLToPath(import.meta.url)) + "/";
const buildCacheDir = astroBuildCacheDir();

// https://astro.build/config
/** @type { import("astro").AstroUserConfig } */
export default defineConfig({
	prefetch: {
		prefetchAll: true,
		defaultStrategy: "hover",
	},
	compressHTML: true,
	devToolbar: { enabled: !process.env.POSTKIT_E2E },
	site: "https://blog.hloth.dev",
	experimental: {
		contentIntellisense: true,
	},
	integrations: [
		svelte(),
		mdx(),
		serviceWorker({
			path: path.resolve(path.join(__dirname, "src/sw.ts")),
		}),
		editor(),
		buildCacheDir ? astroBuildCache() : null,
		astroBrotli(),
	],
	outDir: "dist-new",
	cacheDir: buildCacheDir ?? "./node_modules/.astro",
	output: "static",
	image: {
		domains: ["i.ytimg.com"],
		service: { entrypoint: "./src/lib/images/service.ts" },
	},
	markdown: {
		shikiConfig: {
			themes: CODE_THEMES,
		},
		processor: unified({
			remarkPlugins: [remarkStyledHrs],
			rehypePlugins: [
				rehypeHeadingGroup,
				rehypeSlug,
				[rehypeExternalLinks, { rel: ["nofollow", "noreferrer"] }],
				[
					rehypeAutolinkHeadings,
					{
						behavior: "append",
						properties: {
							class:
								"opacity-0 transition-opacity group-hover/heading:opacity-100 focus-visible:opacity-100 ml-2",
							ariaLabel: "Link to heading",
						},
						content: {
							type: "text",
							value: "#",
						},
					},
				],
				rehypeStyledHrs,
				rehypeHeadlessTables,
				rehypeTableScroll,
			],
		}),
	},
	vite: {
		plugins: [tailwindcss()],
		build: {
			cssTarget: [
				"chrome111",
				"edge111",
				"firefox114",
				"safari16.4",
				"ios16.4",
			],
		},
		optimizeDeps: {
			exclude: ["pow-reaction"],
		},
	},
	env: {
		schema: {
			PUBLIC_WEB_PUSH_KEY: envField.string({
				access: "public",
				context: "client",
			}),
			API_URL: envField.string({
				access: "public",
				context: "client",
			}),
		},
	},
});
