import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { Node } from "prosemirror-model";
import { Step } from "prosemirror-transform";
import { schema } from "../src/mdx-doc/schema";
import { docHash } from "../src/mdx-doc/hash";
import {
	bootSession,
	expectedHash,
	insertStep,
	SOURCE,
} from "./session-fixture";

const { session, file, slug } = await bootSession("session");

describe("editor session", () => {
	test("a step batch is applied, written as a one-line splice and versioned", async () => {
		const state = session.sessionState(await session.getSession(slug));
		const step = insertStep(Node.fromJSON(schema, state.doc), " Edited.");
		const result = await session.saveSteps(slug, {
			version: 0,
			steps: [step],
			hash: expectedHash(state.doc, step),
			saveId: "one",
		});
		expect(result.status).toBe("saved");
		expect(result).toMatchObject({ version: 1 });
		const written = await readFile(file, "utf8");
		expect(written).toBe(
			SOURCE.replace(
				"Second paragraph gets edited.",
				"Second paragraph gets edited. Edited.",
			),
		);
	});

	test("replaying the same saveId returns the same result without rewriting", async () => {
		const state = session.sessionState(await session.getSession(slug));
		const step = insertStep(Node.fromJSON(schema, state.doc), " Twice.");
		const request = {
			version: 1,
			steps: [step],
			hash: expectedHash(state.doc, step),
			saveId: "two",
		};
		const first = await session.saveSteps(slug, request);
		const second = await session.saveSteps(slug, request);
		expect(second).toEqual(first);
		expect((await readFile(file, "utf8")).split("Twice.").length).toBe(2);
	});

	test("a stale version is a conflict and nothing is written", async () => {
		const before = await readFile(file, "utf8");
		const state = session.sessionState(await session.getSession(slug));
		const step = insertStep(Node.fromJSON(schema, state.doc), " Stale.");
		const result = await session.saveSteps(slug, {
			version: 0,
			steps: [step],
			hash: "0",
			saveId: "three",
		});
		expect(result.status).toBe("conflict");
		expect(await readFile(file, "utf8")).toBe(before);
	});

	test("a hash mismatch is reported as divergence and nothing is written", async () => {
		const before = await readFile(file, "utf8");
		const state = session.sessionState(await session.getSession(slug));
		const step = insertStep(Node.fromJSON(schema, state.doc), " Wrong.");
		const result = await session.saveSteps(slug, {
			version: state.version,
			steps: [step],
			hash: "deadbeef",
			saveId: "four",
		});
		expect(result.status).toBe("diverged");
		expect(await readFile(file, "utf8")).toBe(before);
	});

	test("a batch arriving before its predecessor waits for the version", async () => {
		const state = session.sessionState(await session.getSession(slug));
		const doc = Node.fromJSON(schema, state.doc);
		const first = insertStep(doc, " A.");
		const afterFirst = Step.fromJSON(schema, first).apply(doc).doc!;
		const second = insertStep(afterFirst, " B.");
		const late = session.saveSteps(slug, {
			version: state.version + 1,
			steps: [second],
			hash: expectedHash(afterFirst.toJSON(), second),
			saveId: "six",
		});
		await new Promise((r) => setTimeout(r, 50));
		const early = await session.saveSteps(slug, {
			version: state.version,
			steps: [first],
			hash: docHash(afterFirst),
			saveId: "five",
		});
		expect(early.status).toBe("saved");
		expect((await late).status).toBe("saved");
		expect(await readFile(file, "utf8")).toContain("A. B.");
	});
});
