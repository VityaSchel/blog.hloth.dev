import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Fragment, Slice } from "prosemirror-model";
import { ReplaceStep } from "prosemirror-transform";
import { docHash } from "../src/mdx-doc/hash";
import { assetNode } from "../src/media/place";
import {
	forgetUploads,
	trackUpload,
	trashDirectory,
} from "../src/host/asset-trash";
import { bootSession, SOURCE } from "./session-fixture";
import { byText, find } from "./doc-fixture";

const FILES = [
	"b661752a21a53afe.webm",
	"b661752a21a53afe-hvc1.mp4",
	"b661752a21a53afe-poster.avif",
];

const { session, slug, file } = await bootSession("video-poster");
const { documentDirectory } = await import("../src/host/documents");
const directory = documentDirectory(slug);

afterAll(async () => {
	forgetUploads(directory);
	await rm(trashDirectory(directory), { recursive: true, force: true });
});

const inPost = () =>
	FILES.filter((name) => existsSync(path.join(directory, name)));

describe("a video upload saved through the session", () => {
	test("names, writes and trashes the poster like the two video files", async () => {
		for (const name of FILES) await writeFile(path.join(directory, name), name);
		trackUpload(directory, FILES);
		const video = await session.registerImport(
			slug,
			"videob661752a21a53afe",
			FILES[0],
		);
		const identifiers = [
			video,
			await session.registerImport(slug, `${video}Hvc1`, FILES[1]),
			await session.registerNamedImport(slug, `${video}Poster`, FILES[2]),
		];
		expect(identifiers).toEqual([
			"videob661752",
			"videob6617522",
			"videob661752Poster",
		]);
		expect(
			await session.registerNamedImport(slug, `${video}Poster`, "x.avif"),
		).toBe("videob661752Poster2");
		const start = session.sessionState(await session.getSession(slug));
		const doc = (await session.getSession(slug)).doc;
		const second = find(doc, byText("paragraph", "Second"));
		const at = second + doc.nodeAt(second)!.nodeSize;
		const node = assetNode({ files: FILES, identifiers });
		const insert = new ReplaceStep(
			at,
			at,
			new Slice(Fragment.from(node), 0, 0),
		);
		const withVideo = insert.apply(doc).doc!;
		const saved = await session.saveSteps(slug, {
			version: start.version,
			steps: [insert.toJSON()],
			hash: docHash(withVideo),
			saveId: "poster-insert",
			uploads: [FILES[0]],
		});
		expect(saved.status).toBe("saved");
		expect(await readFile(file, "utf8")).toBe(
			`${SOURCE}\n${[
				'import videob661752 from "./b661752a21a53afe.webm";',
				'import videob6617522 from "./b661752a21a53afe-hvc1.mp4";',
				'import videob661752Poster from "./b661752a21a53afe-poster.avif";',
				"",
				'<Video src={videob661752} srcHvc1={videob6617522} poster={videob661752Poster} alt="" />',
			].join("\n")}\n`,
		);
		expect(inPost()).toEqual(FILES);
		const remove = new ReplaceStep(at, at + node.nodeSize, Slice.empty);
		const removed = await session.saveSteps(slug, {
			version: start.version + 1,
			steps: [remove.toJSON()],
			hash: docHash(remove.apply(withVideo).doc!),
			saveId: "poster-delete",
		});
		expect(removed.status).toBe("saved");
		expect(await readFile(file, "utf8")).toBe(SOURCE);
		expect(inPost()).toEqual([]);
		for (const name of FILES)
			expect(existsSync(path.join(trashDirectory(directory), name))).toBe(true);
	});
});
