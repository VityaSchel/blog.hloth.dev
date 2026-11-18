import type { ViteDevServer } from "vite";

type WatcherEvent = { at: string; event: string; file: string };

const KEEP = 40;
const ROUTINE = /\/(?:src\/content|\.astro|\.vite-cache|test-results)\//;

const holder = globalThis as typeof globalThis & {
	__postkitServerStarts?: number;
	__postkitWatcherEvents?: WatcherEvent[];
};

export const restartReport = (starts: number, events: WatcherEvent[]) =>
	[
		`[postkit] astro dev restarted in-process (start ${starts}); last watcher events outside content:`,
		...(events.length
			? events.map(({ at, event, file }) => `  ${at} ${event} ${file}`)
			: ["  none (a plugin called server.restart())"]),
	].join("\n");

export const traceRestarts = (server: ViteDevServer) => {
	const starts = (holder.__postkitServerStarts ?? 0) + 1;
	holder.__postkitServerStarts = starts;
	const events = (holder.__postkitWatcherEvents ??= []);
	if (starts > 1) console.error(restartReport(starts, events));
	for (const event of ["add", "change", "unlink"] as const)
		server.watcher.on(event, (file: string) => {
			if (ROUTINE.test(file)) return;
			events.push({ at: new Date().toISOString().slice(11, 23), event, file });
			events.splice(0, Math.max(0, events.length - KEEP));
		});
};
