import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Node } from "prosemirror-model";
import { Step } from "prosemirror-transform";
import { schema } from "../src/mdx-doc/schema";
import { docHash } from "../src/mdx-doc/hash";
import { byText, find } from "./doc-fixture";

export const SOURCE = `---
title: "Session test"
---

First paragraph stays exactly as written.

Second paragraph gets edited.
`;

let booted:
	| Promise<{ root: string; session: typeof import("../src/host/session") }>
	| undefined;

const boot = () =>
	(booted ??= (async () => {
		const root = await mkdtemp(path.join(tmpdir(), "postkit-session-"));
		process.chdir(root);
		return { root, session: await import("../src/host/session") };
	})());

export const removeSessionRoot = async () => {
	if (booted) await rm((await booted).root, { recursive: true, force: true });
};

export const bootSession = async (name = "session") => {
	const { root, session } = await boot();
	const slug = `drafts/${name}`;
	await mkdir(path.join(root, "src/content", slug), { recursive: true });
	const file = path.join(root, "src/content", slug, "index.mdx");
	await writeFile(file, SOURCE);
	return { root, file, slug, session };
};

export const insertStep = (doc: Node, text: string) => {
	const position = doc
		.resolve(find(doc, byText("paragraph", "Second")) + 1)
		.end();
	return {
		stepType: "replace",
		from: position,
		to: position,
		slice: { content: [{ type: "text", text }] },
	};
};

export const expectedHash = (doc: unknown, step: unknown) => {
	const next = Step.fromJSON(schema, step).apply(
		Node.fromJSON(schema, doc),
	).doc!;
	return docHash(next);
};
