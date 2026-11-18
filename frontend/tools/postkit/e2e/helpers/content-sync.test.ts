import { afterEach, expect, test } from "bun:test";
import { contentDigest } from "./xxh64";
import { workerScoped } from "./paths";

const DIGESTS: [string, string][] = [
	["", "ef46db3751d8e999"],
	["a", "d24ec4f1a98c6e5b"],
	["abcd", "de0327b0d25d92cc"],
	["abcdefgh1", "03501ddb0e0ab18e"],
	["x".repeat(31), "60dd0d01083b99f0"],
	["y".repeat(32), "64da1f1d3495ce66"],
	[
		"---\ntitle: Ünïcode 😀\n---\n\nBody text that is longer than thirty-two bytes.\n",
		"a68e22dd2b6133d1",
	],
];

test("contentDigest matches the content layer's xxhash64 digests", () => {
	for (const [text, digest] of DIGESTS)
		expect(contentDigest(text)).toBe(digest);
});

const saved = { ...process.env };
afterEach(() => {
	process.env = { ...saved };
});

test("workers get their own slugs unless isolation is turned off", () => {
	process.env.TEST_PARALLEL_INDEX = "3";
	delete process.env.E2E_ISOLATE;
	expect(workerScoped("drafts/e2e")).toBe("drafts/w3-e2e");
	process.env.E2E_ISOLATE = "0";
	expect(workerScoped("drafts/e2e")).toBe("drafts/e2e");
	delete process.env.E2E_ISOLATE;
	delete process.env.TEST_PARALLEL_INDEX;
	expect(workerScoped("drafts/markdown")).toBe("drafts/markdown");
});
