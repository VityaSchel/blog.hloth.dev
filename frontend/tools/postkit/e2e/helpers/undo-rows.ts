import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, type Page } from "@playwright/test";
import type { ContractFixture } from "./contract-types";
import { postTrash } from "./trash";
import { CONTRACTS } from "./contract-approval";

export type UndoRow = {
	name: string;
	fixture: ContractFixture;
	setup?: (page: Page) => Promise<unknown>;
	remove: (page: Page) => Promise<unknown>;
	trashed?: string[];
};

export const ROW_FILES = ["blocks", "media", "carousel", "gallery"] as const;
export type RowFile = (typeof ROW_FILES)[number];
export const ROW_EXPORT = "rows";

export const rowFile = (name: RowFile) =>
	path.join(CONTRACTS, "undo-restores", `${name}.rows.ts`);

export type LoadedRows =
	| { file: RowFile; state: "absent" }
	| { file: RowFile; state: "broken"; problem: string }
	| { file: RowFile; state: "rows"; rows: UndoRow[] };

const isRow = (value: unknown): value is UndoRow =>
	typeof value === "object" &&
	value !== null &&
	typeof (value as UndoRow).name === "string" &&
	typeof (value as UndoRow).remove === "function";

export const loadRows = async (file: RowFile): Promise<LoadedRows> => {
	if (!existsSync(rowFile(file))) return { file, state: "absent" };
	const module = (await import(pathToFileURL(rowFile(file)).href)) as Record<
		string,
		unknown
	>;
	const rows = module[ROW_EXPORT];
	if (!Array.isArray(rows))
		return {
			file,
			state: "broken",
			problem: `undo-restores/${file}.rows.ts has no named export "${ROW_EXPORT}" (an array of rows)`,
		};
	const bad = rows.filter((row) => !isRow(row)).length;
	if (bad)
		return {
			file,
			state: "broken",
			problem: `undo-restores/${file}.rows.ts: ${bad} row(s) without a name and a remove step`,
		};
	return { file, state: "rows", rows };
};

export const expectTrashed = async (directory: string, files: string[]) => {
	for (const file of files) {
		await expect
			.poll(() => existsSync(path.join(directory, file)), {
				message: `${file} left the post directory`,
			})
			.toBe(false);
		expect(
			existsSync(path.join(postTrash(directory), file)),
			`${file} is in the trash`,
		).toBe(true);
	}
};
