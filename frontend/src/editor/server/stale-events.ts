import { statSync } from "node:fs";
import type { FSWatcher } from "vite";

const WRITES = new Set(["add", "change"]);

const writtenBefore = (file: unknown, since: number) => {
	if (typeof file !== "string") return false;
	try {
		return statSync(file).mtimeMs < since;
	} catch {
		return false;
	}
};

export const isStaleEvent = (args: unknown[], since: number) => {
	const [event, first, second] = args;
	if (event === "all")
		return WRITES.has(String(first)) && writtenBefore(second, since);
	return WRITES.has(String(event)) && writtenBefore(first, since);
};

export const dropStaleEvents = (watcher: FSWatcher, since = Date.now()) => {
	const emit = watcher.emit.bind(watcher);
	watcher.emit = ((...args: Parameters<FSWatcher["emit"]>) =>
		isStaleEvent(args, since) ? false : emit(...args)) as FSWatcher["emit"];
};
