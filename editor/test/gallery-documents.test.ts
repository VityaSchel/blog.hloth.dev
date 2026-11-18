import { afterEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { bootSession } from "./session-fixture";

await bootSession("gallery-documents");
const {
	assetDirectory,
	documentDirectory,
	readDocument,
	resolveDocument,
	writeDocument,
} = await import("../src/host/documents");
const { galleryAssets, galleryFixture } = await import(
	"../src/host/gallery-documents"
);
const { resolveAsset } = await import("../src/host/asset-trash");
const { importBindings } = await import("../src/host/bindings");
const { fixtureFile } = await import("../src/gallery/fixtures");

const SLUG = "drafts/gallery-components";
const e2e = process.env.POSTKIT_E2E;

afterEach(() => {
	if (e2e === undefined) delete process.env.POSTKIT_E2E;
	else process.env.POSTKIT_E2E = e2e;
});

describe("gallery scene slugs outside e2e", () => {
	test("resolve to the fixture and read it in place", async () => {
		delete process.env.POSTKIT_E2E;
		expect(resolveDocument(SLUG)).toBe(fixtureFile("components"));
		expect(await readDocument(SLUG)).toBe(
			await readFile(fixtureFile("components"), "utf8"),
		);
	});

	test("are read-only: no directory to write into and no document write", async () => {
		delete process.env.POSTKIT_E2E;
		expect(() => documentDirectory(SLUG)).toThrow(/read-only gallery fixture/);
		expect(writeDocument(SLUG, "changed")).rejects.toThrow(
			/read-only gallery fixture/,
		);
		expect(await readDocument(SLUG)).not.toBe("changed");
	});

	test("find the banner the fixture imports", async () => {
		delete process.env.POSTKIT_E2E;
		expect(assetDirectory(SLUG)).toBe(galleryAssets);
		const bindings = await importBindings(SLUG);
		const banner = resolveAsset(assetDirectory(SLUG), bindings.get("banner")!);
		expect(banner).toBe(path.join(galleryAssets, "banner.avif"));
		expect(existsSync(banner!)).toBe(true);
	});

	test("keep the content path in e2e and for names without a fixture", () => {
		expect(galleryFixture(SLUG, { POSTKIT_E2E: "1" })).toBeNull();
		expect(galleryFixture("drafts/gallery-missing", {})).toBeNull();
		expect(galleryFixture("drafts/markdown", {})).toBeNull();
		process.env.POSTKIT_E2E = "1";
		expect(resolveDocument(SLUG)).toEndWith(
			path.join("src/content/drafts/gallery-components/index.mdx"),
		);
		expect(documentDirectory(SLUG)).toEndWith("drafts/gallery-components");
	});
});
