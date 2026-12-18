import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
	originalDescription,
	type OriginalFacts,
} from "blog.hloth.dev-editor/src/media/original-client";

const MANUAL = readFileSync(path.join(import.meta.dir, "MANUAL.md"), "utf8");
const row = MANUAL.split("\n").find((line) =>
	line.startsWith("| Open original on click"),
)!;

const JPEG: OriginalFacts = {
	name: "a47d9fb733594a52-upload.jpg",
	format: "JPEG",
	bytes: 3_565_158,
	width: 4032,
	height: 3024,
	downloads: false,
};
const HEIC: OriginalFacts = { ...JPEG, format: "HEIC", downloads: true };

const plain = (text: string) => text.replaceAll(" ", " ");
const hint = (on: boolean, facts: OriginalFacts) =>
	plain(
		originalDescription({
			on,
			busy: false,
			info: { stored: facts, shipped: on ? facts : null },
		}),
	);

test("the manual quotes the original switch's hints as the panel shows them", () => {
	expect(row).toBeDefined();
	expect(row).toContain(hint(false, JPEG));
	expect(row).toContain(hint(true, HEIC));
	expect(row).toContain(
		originalDescription({
			on: false,
			busy: false,
			info: { stored: null, shipped: null },
		}),
	);
});
