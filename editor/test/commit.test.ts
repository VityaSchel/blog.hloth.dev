import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { Node } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { bootSession, expectedHash, insertStep } from "./session-fixture";

const { session, file, slug } = await bootSession("commit");

const current = async () =>
	session.sessionState(await session.getSession(slug));

describe("a save from a version the server no longer has", () => {
	test("is accepted when its steps on the disk doc give the client's hash", async () => {
		const state = await current();
		const step = insertStep(Node.fromJSON(schema, state.doc), " Restarted.");
		session.invalidateSession(slug);
		const result = await session.saveSteps(slug, {
			version: 7,
			steps: [step],
			hash: expectedHash(state.doc, step),
			saveId: "stale-match",
		});
		expect(result).toEqual({ status: "saved", version: 8 });
		expect(await readFile(file, "utf8")).toContain("edited. Restarted.");
		expect((await current()).version).toBe(8);
	});

	test("is a conflict when another tab changed the doc first", async () => {
		const state = await current();
		const doc = Node.fromJSON(schema, state.doc);
		const mine = insertStep(doc, " Tab A.");
		const theirs = insertStep(doc, " Tab B.");
		const saved = await session.saveSteps(slug, {
			version: state.version,
			steps: [mine],
			hash: expectedHash(state.doc, mine),
			saveId: "tab-a",
		});
		expect(saved.status).toBe("saved");
		const before = await readFile(file, "utf8");
		const result = await session.saveSteps(slug, {
			version: state.version,
			steps: [theirs],
			hash: expectedHash(state.doc, theirs),
			saveId: "tab-b",
		});
		expect(result).toEqual({ status: "conflict", version: state.version + 1 });
		expect(await readFile(file, "utf8")).toBe(before);
	});

	test("is a conflict, not invalid, when its steps no longer fit", async () => {
		const state = await current();
		const result = await session.saveSteps(slug, {
			version: state.version - 1,
			steps: [{ stepType: "replace", from: 9999, to: 9999 }],
			hash: "0",
			saveId: "out-of-range",
		});
		expect(result).toEqual({ status: "conflict", version: state.version });
	});
});
