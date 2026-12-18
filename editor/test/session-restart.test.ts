import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Fragment, Node, Slice } from "prosemirror-model";
import { ReplaceStep } from "prosemirror-transform";
import { schema } from "../src/mdx-doc/schema";
import { createBaseline } from "../src/mdx-doc/serialize";
import { docHash } from "../src/mdx-doc/hash";
import {
	forgetUploads,
	restartRun,
	trackUpload,
	trashDirectory,
} from "../src/host/asset-trash";
import { bootSession, SOURCE } from "./session-fixture";
import { byName, byText, find } from "./doc-fixture";

const FILES = ["photo.avif", "photo-680w.avif", "photo-1360w.avif"];
const IMAGE = `${SOURCE}\nimport photo from "./photo.avif";\n\n<Image src={photo} alt="A photo" />\n`;

const { session, slug, file } = await bootSession("session-restart");
const { documentDirectory } = await import("../src/host/documents");
const directory = documentDirectory(slug);

const imageNode = () => {
	const doc = session.sessionDoc(createBaseline(IMAGE));
	return doc.nodeAt(find(doc, byName("image")))!;
};

const inPost = () =>
	FILES.filter((name) => existsSync(path.join(directory, name)));

afterAll(async () => {
	forgetUploads(directory);
	await rm(trashDirectory(directory), { recursive: true, force: true });
});

describe("undo of a deleted upload after a dev-server restart", () => {
	test("the undo save restores the upload bytes and its files", async () => {
		for (const name of FILES) await writeFile(path.join(directory, name), name);
		trackUpload(directory, FILES);
		const start = session.sessionState(await session.getSession(slug));
		const doc = Node.fromJSON(schema, start.doc);
		const paragraph = find(doc, byText("paragraph", "Second"));
		const at = paragraph + doc.nodeAt(paragraph)!.nodeSize;
		expect(await session.registerImport(slug, "photo", "photo.avif")).toBe(
			"photo",
		);
		const insert = new ReplaceStep(
			at,
			at,
			new Slice(Fragment.from(imageNode()), 0, 0),
		);
		const withImage = insert.apply(doc).doc!;
		const inserted = await session.saveSteps(slug, {
			version: start.version,
			steps: [insert.toJSON()],
			hash: docHash(withImage),
			saveId: "restart-insert",
			uploads: [FILES[0]],
		});
		expect(inserted.status).toBe("saved");
		const uploadState = await readFile(file, "utf8");
		expect(uploadState).toContain('import photo from "./photo.avif";');
		const remove = new ReplaceStep(at, at + imageNode().nodeSize, Slice.empty);
		const removed = await session.saveSteps(slug, {
			version: start.version + 1,
			steps: [remove.toJSON()],
			hash: docHash(remove.apply(withImage).doc!),
			saveId: "restart-delete",
		});
		expect(removed).toEqual({ status: "saved", version: start.version + 2 });
		expect(inPost()).toEqual([]);
		for (const name of FILES)
			expect(existsSync(path.join(trashDirectory(directory), name))).toBe(true);
		restartRun();
		forgetUploads(directory);
		session.invalidateSession(slug);
		const undo = remove.invert(withImage);
		const restored = await session.saveSteps(slug, {
			version: start.version + 2,
			steps: [undo.toJSON()],
			hash: docHash(withImage),
			saveId: "restart-undo",
		});
		expect(restored).toEqual({ status: "saved", version: start.version + 3 });
		expect(await readFile(file, "utf8")).toBe(uploadState);
		expect(inPost()).toEqual(FILES);
	});
});
