import type { Plugin, ViteDevServer } from "vite";
import {
	PENDING_WINDOW_MS,
	classifyReload,
	invalidatedAt,
	isContentPath,
	type HmrPayload,
} from "./reload-classifier";
import { trashFallback } from "./trash-fallback";

export const DATA_STORE_ID = "\0astro:data-layer-content";

type Sender = { send: (...args: unknown[]) => void };

export const contentReloadPlugin = (root: string): Plugin => {
	let pendingContentUntil = 0;

	const install = (server: ViteDevServer, target: Sender) => {
		const original = target.send.bind(target);
		target.send = (...args: unknown[]) => {
			const payload = args[0] as HmrPayload | undefined;
			if (payload?.type !== "full-reload") return original(...args);
			const module =
				server.environments.ssr.moduleGraph.getModuleById(DATA_STORE_ID);
			const replaced = classifyReload(payload, {
				dataStoreInvalidatedAt: invalidatedAt(module),
				pendingContentUntil,
				now: Date.now(),
			});
			if (replaced !== payload)
				server.config.logger.info(
					`[postkit] content change → ${replaced.event} (${payload.path ?? "no path"})`,
					{ timestamp: true },
				);
			return original(replaced);
		};
	};

	return {
		name: "postkit-content-reload",
		hotUpdate: {
			order: "pre",
			handler({ file }) {
				if (isContentPath(root, file))
					pendingContentUntil = Date.now() + PENDING_WINDOW_MS;
			},
		},
		configureServer(server) {
			server.middlewares.use(trashFallback);
			install(server, server.ws as Sender);
		},
	};
};
