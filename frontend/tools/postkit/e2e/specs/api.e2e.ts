import { expect, test } from "@playwright/test";
import {
	docHash,
	Node,
	schema,
	Step,
} from "blog.hloth.dev-editor/src/mdx-doc/index.ts";
import { fixtureSlug, readFixture, writeFixture } from "../helpers/server";

test.afterEach(async () => {
	await writeFixture();
});

const appendStep = (doc: Node, text: string) => {
	let position = 0;
	doc.descendants((node, pos) => {
		if (
			position === 0 &&
			node.isTextblock &&
			node.textContent.startsWith("The quick")
		)
			position = pos + 1 + node.content.size;
		return position === 0;
	});
	return {
		stepType: "replace",
		from: position,
		to: position,
		slice: { content: [{ type: "text", text }] },
	};
};

test("the save API applies steps, replays idempotently and rejects stale versions", async ({
	request,
}) => {
	const state = await (
		await request.get(`/_editor/document?slug=${fixtureSlug}`)
	).json();
	const doc = Node.fromJSON(schema, state.doc);
	const step = appendStep(doc, " Via the API.");
	const next = Step.fromJSON(schema, step).apply(doc).doc!;
	const body = {
		slug: fixtureSlug,
		version: state.version,
		steps: [step],
		hash: docHash(next),
		saveId: "api-1",
	};

	const saved = await request.post("/_editor/save", { data: body });
	expect(saved.status()).toBe(200);
	const result = await saved.json();
	expect(result.status).toBe("saved");
	expect(result.version).toBe(state.version + 1);
	expect(await readFixture()).toContain(
		"keeps running along the river. Via the API.",
	);

	const replay = await request.post("/_editor/save", { data: body });
	expect(await replay.json()).toEqual(result);
	expect((await readFixture()).split("Via the API.").length).toBe(2);

	const stale = await request.post("/_editor/save", {
		data: { ...body, saveId: "api-2" },
	});
	expect(stale.status()).toBe(409);
	expect((await stale.json()).status).toBe("conflict");
});

test("the document API exposes a spanless document", async ({ request }) => {
	const state = await (
		await request.get(`/_editor/document?slug=${fixtureSlug}`)
	).json();
	expect(JSON.stringify(state.doc)).not.toMatch(/"sourceStart":\d/);
	expect(typeof state.hash).toBe("string");
});
