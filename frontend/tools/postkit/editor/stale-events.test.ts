import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { EventEmitter } from "node:events";
import { tmpdir } from "node:os";
import path from "node:path";
import type { FSWatcher } from "vite";
import { dropStaleEvents } from "../../../src/editor/server/stale-events";

const root = mkdtempSync(path.join(tmpdir(), "postkit-stale-events-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const file = (name: string, ageMs: number) => {
	const target = path.join(root, name);
	writeFileSync(target, "");
	const time = (Date.now() - ageMs) / 1000;
	utimesSync(target, time, time);
	return target;
};

test("watcher events for files written before the server started are dropped", () => {
	const synced = file("astro.config.mjs", 60_000);
	const watcher = new EventEmitter() as unknown as FSWatcher;
	dropStaleEvents(watcher, Date.now() - 1_000);
	const seen: string[] = [];
	watcher.on("change", (changed: string) => seen.push(`change ${changed}`));
	watcher.on("add", (added: string) => seen.push(`add ${added}`));
	watcher.on("all", (event: string, changed: string) =>
		seen.push(`all ${event} ${changed}`),
	);
	watcher.on("unlink", (removed: string) => seen.push(`unlink ${removed}`));
	watcher.emit("change", synced);
	watcher.emit("add", synced);
	watcher.emit("all", "change", synced);
	const fresh = file("index.mdx", 0);
	watcher.emit("change", fresh);
	watcher.emit("all", "add", fresh);
	watcher.emit("unlink", synced);
	watcher.emit("change", path.join(root, "missing.ts"));
	expect(seen).toEqual([
		`change ${fresh}`,
		`all add ${fresh}`,
		`unlink ${synced}`,
		`change ${path.join(root, "missing.ts")}`,
	]);
});
