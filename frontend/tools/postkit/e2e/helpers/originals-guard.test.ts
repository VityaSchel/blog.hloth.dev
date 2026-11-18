import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { originalsWrites, snapshotOriginals } from "./originals-guard";

const root = mkdtempSync(path.join(tmpdir(), "postkit-originals-guard-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const touch = (name: string, seconds: number) => {
	mkdirSync(path.join(root, name), { recursive: true });
	utimesSync(path.join(root, name), seconds, seconds);
};

test("reports new and modified e2e slugs only", () => {
	touch("w0-e2e", 1000);
	touch("my-real-post", 1000);
	touch("markdown", 1000);
	const before = snapshotOriginals(root);
	expect([...before.keys()].sort()).toEqual(["markdown", "w0-e2e"]);
	touch("w0-e2e", 2000);
	touch("w3-markdown", 2000);
	touch("e2e-large", 2000);
	touch("my-real-post", 2000);
	expect(
		originalsWrites(before, root)
			.map((target) => path.basename(target))
			.sort(),
	).toEqual(["e2e-large", "w0-e2e", "w3-markdown"]);
});

test("an untouched tree reports nothing", () => {
	const before = snapshotOriginals(root);
	expect(originalsWrites(before, root)).toEqual([]);
	expect(originalsWrites(new Map(), path.join(root, "missing"))).toEqual([]);
});
