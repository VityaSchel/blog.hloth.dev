import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Transform } from "prosemirror-transform";
import type { Node as PmNode } from "prosemirror-model";
import { docHash } from "../src/mdx-doc/hash";
import { jsxAttributes, withAttribute } from "../src/mdx-doc/attributes";
import {
	forgetUploads,
	rememberedImports,
	trackUpload,
	trashDirectory,
} from "../src/host/asset-trash";
import { bootSession, SOURCE } from "./session-fixture";
import { byName, find } from "./doc-fixture";

const IMAGE = "a47d9fb733594a52.avif";
const ORIGINAL = "a47d9fb733594a52-original.jpg";
const SPECIFIER = `${ORIGINAL}?url&no-inline`;
const HEAD = `${SOURCE}\nimport imga47d9fb73 from "./${IMAGE}";\n\n`;
const OFF = `${HEAD}<Image src={imga47d9fb73} alt="" />\n`;
const ON = `${SOURCE}\nimport imga47d9fb73 from "./${IMAGE}";\nimport imga47d9fb73Original from "./${SPECIFIER}";\n\n<Image src={imga47d9fb73} alt="" original={imga47d9fb73Original} />\n`;

const { session, slug, file } = await bootSession("image-original");
const { documentDirectory } = await import("../src/host/documents");
const directory = documentDirectory(slug);
const trash = trashDirectory(directory);

afterAll(async () => {
	forgetUploads(directory);
	await rm(trash, { recursive: true, force: true });
});

const toggled = (doc: PmNode, identifier: string | null) => {
	const at = find(doc, byName("image"));
	const node = doc.nodeAt(at)!;
	const attributes = withAttribute(
		jsxAttributes(node),
		"original",
		identifier ? { kind: "expression", value: identifier } : null,
	);
	return new Transform(doc).setNodeMarkup(at, undefined, {
		...node.attrs,
		attributes,
	});
};

const save = async (identifier: string | null, saveId: string) => {
	const current = await session.getSession(slug);
	const { version } = session.sessionState(current);
	const tr = toggled(current.doc, identifier);
	return session.saveSteps(slug, {
		version,
		steps: tr.steps.map((step) => step.toJSON()),
		hash: docHash(tr.doc),
		saveId,
	});
};

const where = () => ({
	post: existsSync(path.join(directory, ORIGINAL)),
	trash: existsSync(path.join(trash, ORIGINAL)),
});

describe("an image's original saved through the session", () => {
	test("on writes the ?url import and prop, off trashes the file, undo brings both back", async () => {
		await writeFile(file, OFF);
		await writeFile(path.join(directory, IMAGE), "avif");
		await writeFile(path.join(directory, ORIGINAL), "jpeg bytes");
		trackUpload(directory, [ORIGINAL]);
		const identifier = await session.registerSharedImport(
			slug,
			"imga47d9fb73Original",
			SPECIFIER,
		);
		expect(identifier).toBe("imga47d9fb73Original");
		expect(
			await session.registerSharedImport(slug, "anotherName", SPECIFIER),
			"a second picture of the same file shares the import",
		).toBe(identifier);

		expect((await save(identifier, "original-on")).status).toBe("saved");
		expect(await readFile(file, "utf8")).toBe(ON);
		expect(where()).toEqual({ post: true, trash: false });
		expect(rememberedImports(directory).get(identifier)).toBe(
			`import ${identifier} from "./${SPECIFIER}";`,
		);

		expect((await save(null, "original-off")).status).toBe("saved");
		expect(await readFile(file, "utf8")).toBe(OFF);
		expect(where()).toEqual({ post: false, trash: true });

		expect((await save(identifier, "original-undo")).status).toBe("saved");
		expect(await readFile(file, "utf8")).toBe(ON);
		expect(where().post).toBe(true);
		expect(await readFile(path.join(directory, ORIGINAL), "utf8")).toBe(
			"jpeg bytes",
		);
	});

	test("a restarted server still knows the ?url import from the trash index", () => {
		forgetUploads(directory);
		expect(rememberedImports(directory).get("imga47d9fb73Original")).toBe(
			`import imga47d9fb73Original from "./${SPECIFIER}";`,
		);
	});
});
