import { expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { e2eRoutesLeaked, editorPathsIn } from "./build-routes";
import {
	e2eResetRoute,
	editorRoutes,
	galleryRoute,
} from "../../../src/editor/integration";

const patterns = (command: string, e2e: boolean) =>
	editorRoutes(command, e2e).map((route) => route.pattern);

test("the e2e reset route is mounted only in dev with POSTKIT_E2E", () => {
	expect(patterns("dev", true)).toContain(e2eResetRoute.pattern);
	expect(patterns("dev", false)).not.toContain(e2eResetRoute.pattern);
	expect(patterns("dev", false)).toContain("/_editor/save");
	expect(patterns("build", true)).toEqual([]);
	expect(patterns("build", false)).toEqual([]);
	expect(e2eRoutesLeaked()).toEqual([]);
});

test("the gallery route is mounted in dev and never in a build", () => {
	expect(patterns("dev", false)).toContain(galleryRoute.pattern);
	expect(patterns("dev", true)).toContain(galleryRoute.pattern);
	for (const command of ["build", "preview"])
		for (const e2e of [false, true])
			expect(patterns(command, e2e)).not.toContain(galleryRoute.pattern);
});

test("editor paths in a build output are reported", () => {
	const root = mkdtempSync(path.join(tmpdir(), "postkit-build-check-"));
	try {
		mkdirSync(path.join(root, "_editor/e2e"), { recursive: true });
		writeFileSync(path.join(root, "_editor/e2e/reset"), "");
		mkdirSync(path.join(root, "_editor/gallery"), { recursive: true });
		writeFileSync(path.join(root, "_editor/gallery/tooltip"), "");
		writeFileSync(path.join(root, "index.html"), "");
		expect(
			editorPathsIn(root)
				.map((file) => path.relative(root, file))
				.sort(),
		).toEqual([
			"_editor",
			"_editor/e2e",
			"_editor/e2e/reset",
			"_editor/gallery",
			"_editor/gallery/tooltip",
		]);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});
