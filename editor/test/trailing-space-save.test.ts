import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { Node } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { bootSession, expectedHash, insertStep } from "./session-fixture";

const { session, file, slug } = await bootSession("trailing-space");

const typeAndSave = async (char: string) => {
	const state = session.sessionState(await session.getSession(slug));
	const step = insertStep(Node.fromJSON(schema, state.doc), char);
	const result = await session.saveSteps(slug, {
		version: state.version,
		steps: [step],
		hash: expectedHash(state.doc, step),
		saveId: `trailing-space-${state.version}`,
	});
	expect(result.status).toBe("saved");
	return readFile(file, "utf8");
};

describe("a space typed at the end of a paragraph", () => {
	test("is a plain space on disk once the next word is typed", async () => {
		await typeAndSave(" ");
		await typeAndSave("w");
		const saved = await typeAndSave("ord");
		expect(saved).toContain("Second paragraph gets edited. word\n");
		expect(saved).not.toContain("&#x20;");
	});
});
