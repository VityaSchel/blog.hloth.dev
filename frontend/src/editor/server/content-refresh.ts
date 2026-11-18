import { realpath, stat } from "node:fs/promises";
import path from "node:path";
import type { ViteDevServer } from "vite";

type Refresh = () => Promise<void>;

const ASSET_IMPORTS = "content-assets.mjs";

const holder = globalThis as typeof globalThis & {
	__postkitRefreshContent?: Refresh;
	__postkitContentServer?: ViteDevServer;
};

export const keepContentRefresh = (refresh: Refresh, server: ViteDevServer) => {
	holder.__postkitRefreshContent = refresh;
	holder.__postkitContentServer = server;
};

export const invalidateDocument = async (file: string) => {
	const graph = holder.__postkitContentServer?.environments.ssr.moduleGraph;
	if (!graph) return { modules: 0, stale: 0 };
	const written = (await stat(file)).mtimeMs;
	const names = new Set([file, await realpath(file).catch(() => file)]);
	const modules = [...names].flatMap((name) => [
		...(graph.getModulesByFile(name) ?? []),
	]);
	const stale = modules.filter(
		(module) =>
			module.transformResult && module.lastInvalidationTimestamp < written,
	).length;
	for (const module of modules) graph.invalidateModule(module);
	return { modules: modules.length, stale };
};

export const refreshContent = async () => {
	await holder.__postkitRefreshContent?.();
};

export const invalidateContent = (
	server: ViteDevServer,
	dataStoreId: string,
) => {
	const graph = server.moduleGraph;
	const store = graph.getModuleById(dataStoreId);
	if (store) graph.invalidateModule(store);
	const assets = path.join(server.config.root, ".astro", ASSET_IMPORTS);
	for (const module of graph.getModulesByFile(assets) ?? [])
		graph.invalidateModule(module);
};
