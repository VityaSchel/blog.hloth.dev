import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { Fragment, Node, Slice } from "prosemirror-model";
import { ReplaceStep } from "prosemirror-transform";
import { schema } from "../src/mdx-doc/schema";
import { createBaseline } from "../src/mdx-doc/serialize";
import { canonicalJson, docHash } from "../src/mdx-doc/hash";
import { withAttribute, type JsxAttribute } from "../src/mdx-doc/attributes";
import { bootSession, insertStep, SOURCE } from "./session-fixture";
import { byName, byText, find } from "./doc-fixture";

const IMAGE = `${SOURCE}\nimport photo from "./photo.avif";\n\n<Image src={photo} alt="A photo" />\n`;

const { session, slug, file } = await bootSession("doc-hash");

const editorOrdered = (attributes: JsxAttribute[]) =>
	attributes.map((attribute) =>
		"value" in attribute && "name" in attribute
			? { kind: attribute.kind, value: attribute.value, name: attribute.name }
			: attribute,
	);

const uploadedImage = () => {
	const doc = session.sessionDoc(createBaseline(IMAGE));
	const node = doc.nodeAt(find(doc, byName("image")))!;
	const attributes = editorOrdered(node.attrs.attributes as JsxAttribute[]);
	return node.type.create({ ...node.attrs, attributes }, node.content);
};

describe("docHash", () => {
	test("ignores the key order of attribute objects", () => {
		expect(canonicalJson({ kind: "expression", value: "a", name: "src" })).toBe(
			canonicalJson({ kind: "expression", name: "src", value: "a" }),
		);
		const doc = session.sessionDoc(createBaseline(IMAGE));
		const read = doc.nodeAt(find(doc, byName("image")))!;
		expect(docHash(uploadedImage())).toBe(docHash(read));
	});

	test("withAttribute builds the attribute in the reader's key order", () => {
		const [built] = withAttribute([], "src", {
			kind: "expression",
			value: "a",
		});
		expect(Object.keys(built)).toEqual(["kind", "name", "value"]);
	});

	test("an uploaded image saved and read back from disk keeps the client's hash", async () => {
		const start = session.sessionState(await session.getSession(slug));
		const doc = Node.fromJSON(schema, start.doc);
		expect(await session.registerImport(slug, "photo", "photo.avif")).toBe(
			"photo",
		);
		const at = find(doc, byText("paragraph", "Second"));
		const insert = new ReplaceStep(
			at,
			at,
			new Slice(Fragment.from(uploadedImage()), 0, 0),
		);
		const withImage = insert.apply(doc).doc!;
		const inserted = await session.saveSteps(slug, {
			version: start.version,
			steps: [insert.toJSON()],
			hash: docHash(withImage),
			saveId: "hash-insert",
		});
		expect(inserted.status).toBe("saved");
		session.invalidateSession(slug);
		const typed = insertStep(withImage, " After restart.");
		const next = ReplaceStep.fromJSON(schema, typed).apply(withImage).doc!;
		const result = await session.saveSteps(slug, {
			version: start.version + 1,
			steps: [typed],
			hash: docHash(next),
			saveId: "hash-type",
		});
		expect(result.status).toBe("saved");
		expect(await readFile(file, "utf8")).toContain("edited. After restart.");
	});
});
