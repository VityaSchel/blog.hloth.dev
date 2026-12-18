import { expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import type { ViteDevServer } from "vite";
import {
	restartReport,
	traceRestarts,
} from "../../../src/editor/server/restart-trace";

test("a second server start reports the watcher events that preceded it", () => {
	const errors: string[] = [];
	const original = console.error;
	console.error = (line: string) => errors.push(line);
	try {
		const first = { watcher: new EventEmitter() };
		traceRestarts(first as unknown as ViteDevServer);
		first.watcher.emit(
			"change",
			"/root/frontend/src/content/drafts/a/index.mdx",
		);
		first.watcher.emit("change", "/root/frontend/astro.config.mjs");
		traceRestarts({ watcher: new EventEmitter() } as unknown as ViteDevServer);
	} finally {
		console.error = original;
	}
	expect(errors).toHaveLength(1);
	expect(errors[0]).toContain("restarted in-process (start 2)");
	expect(errors[0]).toContain("change /root/frontend/astro.config.mjs");
	expect(errors[0]).not.toContain("src/content");
});

test("a restart with no watcher event names the plugin path", () => {
	expect(restartReport(3, [])).toContain("server.restart()");
});
