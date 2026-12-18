import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Node } from "prosemirror-model";
import { schema } from "../src/mdx-doc/schema";
import {
	forgetUploads,
	reconcileAssets,
	rememberedImports,
	restartRun,
	trackUpload,
	trashDirectory,
} from "../src/host/asset-trash";
import { bootSession, insertStep, SOURCE } from "./session-fixture";

const FILES = ["abc.avif", "abc-680w.avif", "abc-1360w.avif"];

const booted = await bootSession("asset-trash");
const { documentDirectory } = await import("../src/host/documents");
const directory = documentDirectory(booted.slug);
let saves = 0;

const upload = async () => {
	for (const file of FILES) await writeFile(path.join(directory, file), file);
	trackUpload(directory, FILES);
};

const present = () =>
	FILES.filter((file) => existsSync(path.join(directory, file)));

const insertAndUndoInOneSave = async (uploads?: string[]) => {
	const { session, slug } = booted;
	const state = session.sessionState(await session.getSession(slug));
	const insert = insertStep(Node.fromJSON(schema, state.doc), " x");
	const undo = { stepType: "replace", from: insert.from, to: insert.from + 2 };
	return session.saveSteps(slug, {
		version: state.version,
		steps: [insert, undo],
		hash: state.hash,
		saveId: `trash-${saves++}`,
		uploads,
	});
};

const restartServer = () => {
	restartRun();
	forgetUploads(directory);
	booted.session.invalidateSession(booted.slug);
};

const frontmatter = (banner?: string, title = "Session test") =>
	`title: "${title}"${banner ? `\nbanner: ${banner}` : ""}`;

afterEach(() => forgetUploads(directory));

afterAll(() => rm(trashDirectory(directory), { recursive: true, force: true }));

describe("upload cleanup", () => {
	test("an insert undone inside one save trashes the acknowledged upload", async () => {
		await upload();
		const result = await insertAndUndoInOneSave(["abc.avif"]);
		expect(result.status).toBe("saved");
		expect(present()).toEqual([]);
	});

	test("an upload the client has not acknowledged stays on disk", async () => {
		await upload();
		const result = await insertAndUndoInOneSave();
		expect(result.status).toBe("saved");
		expect(present()).toEqual(FILES);
	});
});

describe("undo after a dev-server restart", () => {
	test("an unquoted banner removed before the restart comes back with its variants", async () => {
		await upload();
		const { session, slug, file } = booted;
		await session.setFrontmatter(slug, frontmatter("./abc.avif"));
		await session.setFrontmatter(slug, frontmatter());
		expect(present()).toEqual(FILES);
		restartServer();
		await session.setFrontmatter(slug, frontmatter(undefined, "Renamed"));
		expect(present()).toEqual([]);
		for (const name of FILES)
			expect(existsSync(path.join(trashDirectory(directory), name))).toBe(true);
		await session.setFrontmatter(slug, frontmatter("./abc.avif"));
		expect(present()).toEqual(FILES);
		expect(await readFile(file, "utf8")).toContain("banner: ./abc.avif\n");
		await writeFile(file, SOURCE);
		restartServer();
	});

	test("the tracked-upload index lives next to the trash, never in the post", async () => {
		await upload();
		const index = path.join(trashDirectory(directory), "index.json");
		const parsed = JSON.parse(await readFile(index, "utf8")) as {
			uploads: { files: string[] }[];
		};
		expect(parsed.uploads.map((entry) => entry.files)).toContainEqual(FILES);
		expect(existsSync(path.join(directory, "index.json"))).toBe(false);
	});
});

describe("references and groups", () => {
	const VIDEO = ["clip.mp4", "clip-hvc1.mp4", "clip-poster.avif"];
	let own = "";
	const has = (files: string[]) =>
		files.filter((name) => existsSync(path.join(own, name)));
	const save = (source: string) =>
		reconcileAssets(own, source, [], async () => {});

	const seed = async (files: string[]) => {
		own ||= await mkdtemp(path.join(tmpdir(), "asset-groups-"));
		for (const name of files) await writeFile(path.join(own, name), name);
		trackUpload(own, files);
	};

	afterEach(async () => {
		forgetUploads(own);
		await rm(trashDirectory(own), { recursive: true, force: true });
		await rm(own, { recursive: true, force: true });
		own = "";
	});

	test("a duplicate keeps its file until the last reference goes", async () => {
		await seed(FILES);
		const one = `import a from "./abc.avif";\n\n<Image src={a} />\n`;
		const two = `import b from './abc.avif';\n${one}<Image src={b} />\n`;
		await save(two);
		await save(one);
		expect(has(FILES)).toEqual(FILES);
		await save("Text only.\n");
		expect(has(FILES)).toEqual([]);
	});

	test("a banner reusing a body image keeps it when the block goes", async () => {
		await seed(FILES);
		const banner = `---\nbanner: ./abc.avif\n---\n`;
		await save(`${banner}import a from "./abc.avif";\n\n<Image src={a} />\n`);
		await save(banner);
		expect(has(FILES)).toEqual(FILES);
	});

	test("HDR widths move with their primary, an imported Hvc1 file with its import", async () => {
		await seed(FILES);
		await seed(VIDEO);
		const video = `import v from "./clip.mp4";\nimport vHvc1 from "./clip-hvc1.mp4";\n`;
		await save(`${video}import a from "./abc.avif";\n`);
		await save(video);
		expect(has(FILES)).toEqual([]);
		expect(has(VIDEO)).toEqual(VIDEO);
		await save("");
		expect(has(VIDEO)).toEqual([]);
		for (const name of [...FILES, ...VIDEO])
			expect(existsSync(path.join(trashDirectory(own), name))).toBe(true);
		forgetUploads(own);
		await save(`import a from "./abc.avif";\nimport v from "./clip.mp4";\n`);
		expect(has(FILES)).toEqual(FILES);
		expect(has(VIDEO)).toEqual(["clip.mp4", "clip-poster.avif"]);
		await save(`import a from "./abc.avif";\n${video}`);
		expect(has(VIDEO)).toEqual(VIDEO);
	});

	test("an upload's import binding is remembered across a restart", async () => {
		await seed(FILES);
		await save(`import photo from "./abc.avif";\n\n<Image src={photo} />\n`);
		await save("Text only.\n");
		forgetUploads(own);
		expect([...rememberedImports(own)]).toEqual([
			["photo", 'import photo from "./abc.avif";'],
		]);
	});

	test("a reference never pulls a name out of a longer path", async () => {
		await seed(FILES);
		await save(`import a from "./abc.avif";\n`);
		await save(
			`import a from "../abc.avif";\nSee ./abc.avifx and x./abc.avif.\n`,
		);
		expect(has(FILES)).toEqual([]);
	});
});
