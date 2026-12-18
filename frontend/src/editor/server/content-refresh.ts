import { realpath, stat } from "node:fs/promises";
import path from "node:path";
import {
	isRunnableDevEnvironment,
	type EnvironmentModuleGraph,
	type EnvironmentModuleNode,
	type ViteDevServer,
} from "vite";
import { invalidatedAt } from "./reload-classifier";

type Refresh = () => Promise<void>;
type Pick = (graph: EnvironmentModuleGraph) => EnvironmentModuleNode[];

const ASSET_IMPORTS = "content-assets.mjs";

const holder = globalThis as typeof globalThis & {
	__postkitRefreshContent?: Refresh;
	__postkitContentServer?: ViteDevServer;
};

export const keepContentRefresh = (refresh: Refresh, server: ViteDevServer) => {
	holder.__postkitRefreshContent = refresh;
	holder.__postkitContentServer = server;
};

const byFiles =
	(files: string[]): Pick =>
	(graph) =>
		files.flatMap((file) => [...(graph.getModulesByFile(file) ?? [])]);

const dropModules = (server: ViteDevServer, pick: Pick) => {
	const timestamp = Date.now();
	for (const environment of Object.values(server.environments)) {
		const graph = environment.moduleGraph;
		const modules = pick(graph);
		for (const module of modules)
			graph.invalidateModule(module, undefined, timestamp, true);
		if (!isRunnableDevEnvironment(environment)) continue;
		const evaluated = environment.runner.evaluatedModules;
		for (const { id } of modules) {
			const node = id ? evaluated.getModuleById(id) : undefined;
			if (node) evaluated.invalidateModule(node);
		}
	}
};

export const invalidateDocument = async (file: string) => {
	const server = holder.__postkitContentServer;
	if (!server) return { modules: 0, stale: 0 };
	const written = (await stat(file)).mtimeMs;
	const pick = byFiles([
		...new Set([file, await realpath(file).catch(() => file)]),
	]);
	const modules = pick(server.environments.ssr.moduleGraph);
	const stale = modules.filter(
		(module) =>
			module.transformResult && (invalidatedAt(module) ?? 0) < written,
	).length;
	dropModules(server, pick);
	return { modules: modules.length, stale };
};

export const refreshContent = async () => {
	await holder.__postkitRefreshContent?.();
};

export const invalidateContent = (
	server: ViteDevServer,
	dataStoreId: string,
) => {
	const assets = path.join(server.config.root, ".astro", ASSET_IMPORTS);
	dropModules(server, (graph) => {
		const store = graph.getModuleById(dataStoreId);
		return [...(store ? [store] : []), ...byFiles([assets])(graph)];
	});
};
