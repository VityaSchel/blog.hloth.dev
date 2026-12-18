import { afterAll, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Fragment, Slice, type Node } from "prosemirror-model";
import { ReplaceStep, Transform, type Step } from "prosemirror-transform";
import { docHash } from "../src/mdx-doc/hash";
import { jsxAttributes, withAttribute } from "../src/mdx-doc/attributes";
import { assetNode } from "../src/media/place";
import {
	forgetUploads,
	trackUpload,
	trashDirectory,
} from "../src/host/asset-trash";
import { bootSession, SOURCE } from "./session-fixture";
import { byText, find } from "./doc-fixture";

const STEM = "c4fe0a11b2d3e4f5";
const FILES = [`${STEM}.webm`, `${STEM}-hvc1.mp4`, `${STEM}-poster.avif`];
const CHOSEN = `${STEM}-poster-1200ms.avif`;

const { session, slug, file } = await bootSession("frame-poster");
const { documentDirectory } = await import("../src/host/documents");
const directory = documentDirectory(slug);
const trash = trashDirectory(directory);

afterAll(async () => {
	forgetUploads(directory);
	await rm(trash, { recursive: true, force: true });
});

let version = 0;
let saves = 0;
const save = async (doc: Node, step: Step) => {
	const next = step.apply(doc).doc!;
	const saved = await session.saveSteps(slug, {
		version: version++,
		steps: [step.toJSON()],
		hash: docHash(next),
		saveId: `frame-poster-${saves++}`,
	});
	expect(saved.status).toBe("saved");
	return next;
};

const bytes = (folder: string, name: string) =>
	existsSync(path.join(folder, name))
		? readFile(path.join(folder, name), "utf8")
		: Promise.resolve(null);

const block = (poster: string, posterFile: string) =>
	`${SOURCE}\n${[
		`import videoc4fe0a1 from "./${FILES[0]}";`,
		`import videoc4fe0a12 from "./${FILES[1]}";`,
		`import ${poster} from "./${posterFile}";`,
		"",
		`<Video src={videoc4fe0a1} srcHvc1={videoc4fe0a12} poster={${poster}} alt="" />`,
	].join("\n")}\n`;

describe("a poster chosen from a frame", () => {
	test("swaps one import, trashes the old file, and ⌘Z and ⇧⌘Z swap them back byte for byte", async () => {
		for (const name of FILES) await writeFile(path.join(directory, name), name);
		trackUpload(directory, FILES);
		const video = await session.registerImport(slug, `video${STEM}`, FILES[0]);
		const identifiers = [
			video,
			await session.registerImport(slug, `${video}Hvc1`, FILES[1]),
			await session.registerNamedImport(slug, `${video}Poster`, FILES[2]),
		];
		const doc = (await session.getSession(slug)).doc;
		const second = find(doc, byText("paragraph", "Second"));
		const at = second + doc.nodeAt(second)!.nodeSize;
		const node = assetNode({ files: FILES, identifiers });
		const insert = new ReplaceStep(
			at,
			at,
			new Slice(Fragment.from(node), 0, 0),
		);
		const withVideo = await save(doc, insert);
		const original = block("videoc4fe0a1Poster", FILES[2]);
		expect(await readFile(file, "utf8")).toBe(original);

		await writeFile(path.join(directory, CHOSEN), "frame 13");
		trackUpload(directory, [CHOSEN]);
		const chosen = await session.registerSharedImport(
			slug,
			`${video}Poster`,
			CHOSEN,
		);
		expect(chosen).toBe("videoc4fe0a1Poster2");
		expect(
			await session.registerSharedImport(slug, `${video}Poster`, CHOSEN),
		).toBe(chosen);
		const attributes = withAttribute(jsxAttributes(node), "poster", {
			kind: "expression",
			value: chosen,
		});
		const [swap] = new Transform(withVideo).setNodeMarkup(at, undefined, {
			...node.attrs,
			attributes,
		}).steps;
		const swapped = await save(withVideo, swap);
		const changed = block(chosen, CHOSEN);
		expect(await readFile(file, "utf8")).toBe(changed);
		expect(await bytes(directory, FILES[2])).toBeNull();
		expect(await bytes(trash, FILES[2])).toBe(FILES[2]);
		expect(await bytes(directory, CHOSEN)).toBe("frame 13");

		const undone = await save(swapped, swap.invert(withVideo));
		expect(await readFile(file, "utf8")).toBe(original);
		expect(await bytes(directory, FILES[2])).toBe(FILES[2]);
		expect(await bytes(directory, CHOSEN)).toBeNull();
		expect(await bytes(trash, CHOSEN)).toBe("frame 13");

		await save(undone, swap);
		expect(await readFile(file, "utf8")).toBe(changed);
		expect(await bytes(directory, CHOSEN)).toBe("frame 13");
		expect(await bytes(directory, FILES[2])).toBeNull();
		for (const name of FILES.slice(0, 2))
			expect(await bytes(directory, name)).toBe(name);
	});
});
