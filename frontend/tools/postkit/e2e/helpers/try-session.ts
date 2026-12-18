import { mkdir } from "node:fs/promises";
import path from "node:path";
import {
	REAL_POST_SLUG,
	newTryRoot,
	prepareTryRoot,
	tryPostFile,
	writeMarker,
} from "./try-root";
import { pickPort, tryEnv } from "./try-env";
import { launchServer } from "./try-server";

export type TrySession = {
	root: string;
	port: number;
	origin: string;
	editorUrl: string;
	galleryUrl: string;
	postFile: string;
	originals: string;
	log: string;
	stop: () => Promise<void>;
};

export type TryOptions = {
	port?: number;
	root?: string;
	echo?: boolean;
	timeoutMs?: number;
	signal?: AbortSignal;
	resume?: boolean;
};

export const startTry = async (
	options: TryOptions = {},
): Promise<TrySession> => {
	const { signal } = options;
	const port = await pickPort(options.port);
	const root = options.root ?? newTryRoot();
	await mkdir(root, { recursive: true });
	const marker = { pid: process.pid, port, started: new Date().toISOString() };
	await writeMarker(root, marker);
	signal?.throwIfAborted();
	if (!options.resume) await prepareTryRoot(root);
	const { env, originals } = await tryEnv(root);
	const log = path.join(root, "astro.log");
	const origin = `http://127.0.0.1:${port}`;
	const editorUrl = `${origin}/editor/${REAL_POST_SLUG}`;
	const server = await launchServer({
		command: "bun",
		args: ["--env-file", ".env.development", "--bun", "astro", "dev"].concat([
			"--port",
			String(port),
			"--host",
			"127.0.0.1",
			"--ignore-lock",
		]),
		cwd: path.join(root, "frontend"),
		env,
		port,
		readyUrl: editorUrl,
		log,
		echo: options.echo,
		timeoutMs: options.timeoutMs,
		signal,
		onSpawn: (server) => writeMarker(root, { ...marker, server }),
	});
	return {
		root,
		port,
		origin,
		editorUrl,
		galleryUrl: `${origin}/_editor/gallery`,
		postFile: tryPostFile(root),
		originals,
		log,
		stop: server.stop,
	};
};

export * from "./try-view";
