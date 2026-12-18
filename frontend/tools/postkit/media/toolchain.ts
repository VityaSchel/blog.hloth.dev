import { spawn, type ChildProcess } from "node:child_process";
import { accessSync, constants } from "node:fs";
import path from "node:path";
import { throwIfAborted } from "./cancel";

const TOOLS = [
	"avifenc",
	"avifdec",
	"avifgainmaputil",
	"exiftool",
	"ffmpeg",
	"ffprobe",
	"magick",
	"swiftc",
	"xattr",
] as const;

type Tool = (typeof TOOLS)[number];

type CommandResult = { stdout: string; stderr: string; code: number };

export const locate = (tool: string): string | null => {
	for (const directory of (process.env.PATH ?? "").split(path.delimiter)) {
		const candidate = path.join(directory, tool);
		try {
			accessSync(candidate, constants.X_OK);
			return candidate;
		} catch {
			continue;
		}
	}
	return null;
};

const KILL_GRACE_MS = 1000;

const killAfterGrace = (child: ChildProcess) => () =>
	setTimeout(() => {
		if (child.exitCode === null && child.signalCode === null)
			child.kill("SIGKILL");
	}, KILL_GRACE_MS).unref();

export const run = (
	argv: string[],
	signal?: AbortSignal,
): Promise<CommandResult> =>
	new Promise((resolve) => {
		const [stdout, stderr]: Buffer[][] = [[], []];
		const child = spawn(argv[0], argv.slice(1), {
			stdio: ["ignore", "pipe", "pipe"],
			signal,
		});
		signal?.addEventListener("abort", killAfterGrace(child), { once: true });
		child.stdout.on("data", (chunk: Buffer) => stdout.push(chunk));
		child.stderr.on("data", (chunk: Buffer) => stderr.push(chunk));
		const text = (chunks: Buffer[]) => Buffer.concat(chunks).toString("utf8");
		child.on("error", (error) =>
			resolve({ stdout: "", stderr: String(error), code: 127 }),
		);
		child.on("close", (code, signal) =>
			resolve({
				stdout: text(stdout),
				stderr: text(stderr) || (signal ? `killed by ${signal}` : ""),
				code: code ?? 128,
			}),
		);
	});

export const runOrThrow = async (
	argv: string[],
	signal?: AbortSignal,
): Promise<string> => {
	throwIfAborted(signal);
	const { stdout, stderr, code } = await run(argv, signal);
	throwIfAborted(signal);
	if (code !== 0)
		throw new Error(`postkit: ${argv[0]} exited ${code}\n${stderr.trim()}`);
	return stdout;
};

const STARTUP_PROBE: Record<Tool, string[]> = {
	avifenc: ["--version"],
	avifdec: ["--version"],
	avifgainmaputil: ["help"],
	exiftool: ["-ver"],
	ffmpeg: ["-version"],
	ffprobe: ["-version"],
	magick: ["-version"],
	swiftc: ["--version"],
	xattr: ["-h"],
};

export type ToolStatus = {
	tool: string;
	path: string | null;
	ok: boolean;
	detail: string;
};

const firstLines = (text: string, count = 3) =>
	text.trim().split("\n").slice(0, count).join("\n");

export const startable = async (
	tool: string,
	argv: string[],
	accept: (code: number) => boolean = (code) => code === 0,
	describe: (output: string) => string = (output) => firstLines(output, 1),
): Promise<ToolStatus> => {
	const found = argv[0].includes("/") ? argv[0] : locate(argv[0]);
	if (!found) return { tool, path: null, ok: false, detail: "not on PATH" };
	const { stdout, stderr, code } = await run([found, ...argv.slice(1)]);
	const ok = accept(code);
	const detail = ok
		? describe(stdout || stderr)
		: `cannot start (exit ${code}): ${firstLines(stderr || stdout)}`;
	return { tool, path: found, ok, detail };
};

export const probeTool = (tool: Tool, describe?: (output: string) => string) =>
	startable(tool, [tool, ...STARTUP_PROBE[tool]], undefined, describe);

export const cachedProbe = <T>(probe: () => Promise<T>) => {
	let result: Promise<T> | undefined;
	return () => (result ??= probe());
};

export const listsJobsOption = (help: string) =>
	/(?:^|[\s,[])--jobs(?![\w-])/m.test(help);

export const combineSupportsJobs = cachedProbe(async () => {
	const { stdout, stderr } = await run([
		"avifgainmaputil",
		"combine",
		"--help",
	]);
	return listsJobsOption(`${stdout}\n${stderr}`);
});

export const versionLineOf = (help: string) =>
	help
		.split("\n")
		.map((line) => line.trim())
		.find((line) => line.startsWith("Version:"));

export const gainMapToolDetail = (help: string, combineJobs: boolean) =>
	[
		versionLineOf(help) ?? `version unknown: ${firstLines(help, 1)}`,
		combineJobs
			? "combine: multithreaded (--jobs all)"
			: "combine: single-threaded (no --jobs)",
	].join("\n");

export const doctorTools = async (): Promise<ToolStatus[]> => {
	const combineJobs = await combineSupportsJobs();
	const describe: Partial<Record<Tool, (output: string) => string>> = {
		avifgainmaputil: (help) => gainMapToolDetail(help, combineJobs),
	};
	return Promise.all(TOOLS.map((tool) => probeTool(tool, describe[tool])));
};
