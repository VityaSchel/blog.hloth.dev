import type { AstroIntegration } from "astro";
import { searchForWorkspaceRoot, type UserConfig } from "vite";
import { isUnifiedProcessor } from "@astrojs/markdown-remark";
import { lstatSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { contentReloadPlugin, DATA_STORE_ID } from "./server/vite-plugin";
import { contentReloadPageScript } from "./server/page-script";
import { remarkGlyphRuns } from "./server/remark-glyph-runs";
import {
	invalidateContent,
	keepContentRefresh,
} from "./server/content-refresh";
import { sweepStaging } from "./server/staging-sweep";
import { svelteHashPin } from "./server/svelte-hash";
import { traceRestarts } from "./server/restart-trace";
import { dropStaleEvents } from "./server/stale-events";
import { TRASH_ROOT } from "blog.hloth.dev-editor/src/host/asset-index";

const routes = [
	{ pattern: "/editor", entrypoint: "./src/editor/routes/index.astro" },
	{
		pattern: "/editor/[...slug]",
		entrypoint: "./src/editor/routes/post.astro",
	},
	{ pattern: "/_editor/save", entrypoint: "./src/editor/routes/save.ts" },
	{ pattern: "/_editor/media", entrypoint: "./src/editor/routes/media.ts" },
	{
		pattern: "/_editor/original",
		entrypoint: "./src/editor/routes/original.ts",
	},
	{
		pattern: "/_editor/poster",
		entrypoint: "./src/editor/routes/poster.ts",
	},
	{ pattern: "/_editor/render", entrypoint: "./src/editor/routes/render.ts" },
	{ pattern: "/_editor/preview", entrypoint: "./src/editor/routes/preview.ts" },
	{
		pattern: "/_editor/highlight",
		entrypoint: "./src/editor/routes/highlight.ts",
	},
	{ pattern: "/_editor/watch", entrypoint: "./src/editor/routes/watch.ts" },
	{
		pattern: "/_editor/document",
		entrypoint: "./src/editor/routes/document.ts",
	},
	{
		pattern: "/_editor/frontmatter",
		entrypoint: "./src/editor/routes/frontmatter.ts",
	},
];

export const galleryRoute = {
	pattern: "/_editor/gallery/[...story]",
	entrypoint: "./src/editor/routes/gallery.astro",
};

export const e2eResetRoute = {
	pattern: "/_editor/e2e/reset",
	entrypoint: "./src/editor/routes/e2e-reset.ts",
};

export const editorRoutes = (
	command: string,
	e2e = process.env.POSTKIT_E2E === "1",
) =>
	command !== "dev"
		? []
		: [...routes, galleryRoute, ...(e2e ? [e2eResetRoute] : [])];

const clientDependencies = [
	"prosemirror-commands",
	"prosemirror-dropcursor",
	"prosemirror-gapcursor",
	"prosemirror-history",
	"prosemirror-inputrules",
	"prosemirror-keymap",
	"prosemirror-model",
	"prosemirror-schema-list",
	"prosemirror-state",
	"prosemirror-transform",
	"prosemirror-view",
	"clsx",
	"tailwind-merge",
	"tailwind-variants",
	"style-to-js",
	"style-to-object",
	"retext",
	"retext-smartypants",
	"extend",
	"unified",
	"remark-parse",
	"remark-stringify",
	"remark-mdx",
	"remark-gfm",
	"remark-frontmatter",
];

const workspacePackages = ["blog.hloth.dev-editor", "blog.hloth.dev-shared"];

const linkedContent = (root: string) => {
	try {
		return lstatSync(path.join(root, "src/content")).isSymbolicLink();
	} catch {
		return false;
	}
};

const keepLinks: UserConfig = {
	resolve: { preserveSymlinks: true },
	optimizeDeps: { include: clientDependencies, exclude: workspacePackages },
};

const isolated = (root: string): UserConfig =>
	process.env.POSTKIT_E2E || process.env.POSTKIT_TRY === "1"
		? { cacheDir: path.join(root, ".vite-cache"), ...keepLinks }
		: linkedContent(root)
			? keepLinks
			: { optimizeDeps: { include: clientDependencies } };

export const editor = (): AstroIntegration => ({
	name: "postkit-editor",
	hooks: {
		"astro:config:setup": ({
			addMiddleware,
			command,
			config,
			injectRoute,
			injectScript,
			logger,
			updateConfig,
		}) => {
			if (command !== "dev") return;
			const { processor } = config.markdown;
			if (!processor || !isUnifiedProcessor(processor))
				throw new Error(
					"postkit needs markdown.processor: unified() for glyph runs",
				);
			const root = fileURLToPath(config.root).replace(/\/$/, "");
			for (const route of editorRoutes(command)) injectRoute(route);
			addMiddleware({
				entrypoint: new URL("./src/editor/server/middleware.ts", config.root),
				order: "post",
			});
			injectScript("page", contentReloadPageScript);
			updateConfig({
				markdown: { remarkPlugins: [remarkGlyphRuns] },
				vite: {
					plugins: [contentReloadPlugin(root), svelteHashPin()],
					server: { fs: { allow: [searchForWorkspaceRoot(root), TRASH_ROOT] } },
					...isolated(root),
				},
			});
			logger.info("editor available at /editor");
		},
		"astro:server:setup": ({ server, refreshContent }) => {
			void sweepStaging();
			if (process.env.POSTKIT_E2E !== "1") return;
			dropStaleEvents(server.watcher);
			traceRestarts(server);
			if (!refreshContent) return;
			keepContentRefresh(async () => {
				await refreshContent({});
				invalidateContent(server, DATA_STORE_ID);
			}, server);
		},
	},
});
