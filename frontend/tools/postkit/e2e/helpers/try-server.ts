import { spawn, type ChildProcess } from "node:child_process";
import { createWriteStream } from "node:fs";
import { stopListeners } from "./server-restart";

export type LaunchOptions = {
	command: string;
	args: string[];
	cwd: string;
	env: NodeJS.ProcessEnv;
	port: number;
	readyUrl: string;
	log: string;
	echo?: boolean;
	timeoutMs?: number;
	signal?: AbortSignal;
	onSpawn?: (pid: number) => void | Promise<void>;
};

export type LaunchedServer = {
	pid: number;
	stop: () => Promise<void>;
};

const isDone = (child: ChildProcess) =>
	child.exitCode !== null || child.signalCode !== null;

const signalGroup = (child: ChildProcess, signal: NodeJS.Signals) => {
	try {
		process.kill(-child.pid!, signal);
	} catch {
		child.kill(signal);
	}
};

const exited = (child: ChildProcess) =>
	new Promise<void>((resolve) => {
		if (isDone(child)) return resolve();
		child.once("exit", () => resolve());
	});

const interrupted = (signal?: AbortSignal) =>
	new Error(`postkit:try: startup interrupted (${signal?.reason ?? "abort"})`);

const pause = (ms: number, signal?: AbortSignal) =>
	new Promise<void>((resolve) => {
		const timer = setTimeout(done, ms);
		function done() {
			clearTimeout(timer);
			signal?.removeEventListener("abort", done);
			resolve();
		}
		signal?.addEventListener("abort", done, { once: true });
	});

const waitReady = async (
	child: ChildProcess,
	options: LaunchOptions,
	timeoutMs: number,
) => {
	const { readyUrl, signal } = options;
	const started = Date.now();
	let last = "";
	while (Date.now() - started < timeoutMs) {
		if (signal?.aborted) throw interrupted(signal);
		if (isDone(child))
			throw new Error(`astro dev exited before ${readyUrl} answered; ${last}`);
		const response = await fetch(readyUrl, { signal }).catch(String);
		if (typeof response !== "string" && response.ok) return;
		last = typeof response === "string" ? response : `HTTP ${response.status}`;
		await pause(500, signal);
	}
	throw new Error(
		`postkit:try: ${readyUrl} not ready after ${timeoutMs} ms (${last})`,
	);
};

export const launchServer = async (
	options: LaunchOptions,
): Promise<LaunchedServer> => {
	if (options.signal?.aborted) throw interrupted(options.signal);
	const output = createWriteStream(options.log, { flags: "a" });
	const child = spawn(options.command, options.args, {
		cwd: options.cwd,
		env: options.env,
		stdio: ["ignore", "pipe", "pipe"],
		detached: true,
	});
	const terminate = () => signalGroup(child, "SIGTERM");
	process.once("exit", terminate);
	for (const stream of [child.stdout, child.stderr])
		stream?.on("data", (chunk) => {
			output.write(chunk);
			if (options.echo) process.stdout.write(chunk);
		});
	let stopping: Promise<void> | undefined;
	const stop = () =>
		(stopping ??= (async () => {
			process.off("exit", terminate);
			terminate();
			await exited(child);
			await stopListeners(options.port);
			output.end();
		})());
	try {
		await options.onSpawn?.(child.pid!);
		await waitReady(child, options, options.timeoutMs ?? 180_000);
	} catch (error) {
		await stop();
		throw error;
	}
	return { pid: child.pid!, stop };
};
