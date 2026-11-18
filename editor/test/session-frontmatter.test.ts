import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { Node } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import { bootSession, expectedHash } from "./session-fixture";

const { session, file, slug } = await bootSession("session-frontmatter");

describe("frontmatter and imports live in the session", () => {
	test("setFrontmatter rewrites only the frontmatter", async () => {
		const before = await readFile(file, "utf8");
		await session.setFrontmatter(slug, 'title: "Session test"\nreadTime: 12');
		const after = await readFile(file, "utf8");
		expect(
			after.startsWith('---\ntitle: "Session test"\nreadTime: 12\n---\n'),
		).toBe(true);
		expect(after.slice(after.indexOf("\n---\n") + 5)).toBe(
			before.slice(before.indexOf("\n---\n") + 5),
		);
	});

	test("registerImport yields unique identifiers and the import is written with the block", async () => {
		const first = await session.registerImport(slug, "imgabc", "abc.avif");
		const second = await session.registerImport(slug, "imgabc", "def.avif");
		expect(first).toBe("imgabc");
		expect(second).toBe("imgabc2");
		const state = session.sessionState(await session.getSession(slug));
		const size = Node.fromJSON(schema, state.doc).content.size;
		const step = {
			stepType: "replace",
			from: size,
			to: size,
			slice: {
				content: [
					{
						type: "jsxBlock",
						attrs: {
							name: "Image",
							attributes: [{ kind: "expression", name: "src", value: first }],
							selfClosing: true,
						},
					},
				],
			},
		};
		const result = await session.saveSteps(slug, {
			version: state.version,
			steps: [step],
			hash: expectedHash(state.doc, step),
			saveId: "seven",
		});
		expect(result.status).toBe("saved");
		const written = await readFile(file, "utf8");
		expect(written).toContain(
			'import imgabc from "./abc.avif";\n\n<Image src={imgabc} />',
		);
		expect(written).not.toContain("def.avif");
	});
});
