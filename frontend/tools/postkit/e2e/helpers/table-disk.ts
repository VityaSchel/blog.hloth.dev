import { expect } from "@playwright/test";
import { tableSource } from "./table-edit";
import type { Box } from "./table-narrow-probe";

export const cellCounts = (table: string) =>
	table.split("\n").map(
		(line) =>
			line
				.trim()
				.replace(/^\||\|$/g, "")
				.split("|").length,
	);

export const expectOnlyTableChanged = (file: string, base: string) => {
	const outside = (source: string) => source.replace(tableSource(source), "");
	expect(tableSource(file)).not.toBe("");
	expect(outside(file)).toBe(outside(base));
};

export const intersects = (a: Box, b: Box) =>
	a.left < b.right - 0.5 &&
	b.left < a.right - 0.5 &&
	a.top < b.bottom - 0.5 &&
	b.top < a.bottom - 0.5;
