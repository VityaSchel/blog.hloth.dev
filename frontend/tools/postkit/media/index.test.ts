import { describe, expect, test } from "bun:test";
import path from "node:path";
import { homedir } from "node:os";
import { originalsRoot } from "./index";

const shared = path.join(
	homedir(),
	"Library/Application Support/postkit/originals",
);

describe("originalsRoot", () => {
	test("e2e runs keep originals under their own root", () => {
		expect(
			originalsRoot({ POSTKIT_E2E: "1", POSTKIT_E2E_ROOT: "/tmp/e2e-a" }),
		).toBe("/tmp/e2e-a/originals");
	});

	test("the author's server uses Application Support", () => {
		expect(originalsRoot({})).toBe(shared);
		expect(originalsRoot({ POSTKIT_E2E_ROOT: "/tmp/e2e-a" })).toBe(shared);
		expect(originalsRoot({ POSTKIT_E2E: "1" })).toBe(shared);
	});
});
