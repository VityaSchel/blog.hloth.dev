import { expect, test } from "@playwright/test";
import { releaseEditor, waitForRenders, waitForSaved } from "../helpers/editor";
import { useFixture, type FixtureName } from "../helpers/fixture";
import { missingFiles } from "../helpers/contract-page";
import { visibleToastCounts } from "../helpers/toast-watch";
import {
	expectTrashed,
	loadRows,
	ROW_FILES,
	type UndoRow,
} from "../helpers/undo-rows";
import type { ContractFixture } from "../helpers/contract-types";
import { press } from "./keys";
import { quarantineEntries, quarantineTest } from "../helpers/quarantine";

const heldBy = (title: string) =>
	quarantineEntries().find((entry) =>
		entry.tests?.some((pattern) => new RegExp(pattern).test(title)),
	)?.id;

const FIXTURES: Record<ContractFixture, FixtureName> = {
	blocks: "blocks",
	uploads: "uploads",
	carousel: "carousel",
	gallery: "gallery",
	"real-post": "markdown",
};

const loaded = await Promise.all(ROW_FILES.map(loadRows));

test.use({ viewport: { width: 720, height: 900 } });
test.afterEach(({ page }) => releaseEditor(page));

const restores = async (
	page: Parameters<UndoRow["remove"]>[0],
	row: UndoRow,
) => {
	const fixture = useFixture(FIXTURES[row.fixture]);
	await fixture.write();
	await fixture.open(page);
	await waitForRenders(page);
	if (row.setup) {
		await row.setup(page);
		await waitForSaved(page);
	}
	const before = await fixture.readDisk();
	const toasts = await visibleToastCounts(page);
	await row.remove(page);
	await waitForSaved(page);
	const removed = await fixture.readDisk();
	expect(removed, "the row deleted something").not.toBe(before);
	await press(page, "history.undo");
	await waitForSaved(page);
	await expect
		.poll(fixture.readDisk, { message: "one undo restores the bytes" })
		.toBe(before);
	expect(
		missingFiles(before, fixture.directory),
		"every referenced file is back",
	).toEqual([]);
	expect(await toasts.read(), "no toast was raised").toEqual([0]);
	await press(page, "history.redo");
	await waitForSaved(page);
	await expect
		.poll(fixture.readDisk, { message: "redo deletes again" })
		.toBe(removed);
	await expectTrashed(fixture.directory, row.trashed ?? []);
};

for (const entry of loaded) {
	if (entry.state === "broken")
		test(`undo-restores · ${entry.file} · row file`, () => {
			throw new Error(entry.problem);
		});
	if (entry.state === "rows")
		for (const row of entry.rows)
			test(`undo-restores · ${entry.file} · ${row.name}`, ({ page }) => {
				const held = heldBy(`undo-restores · ${entry.file} · ${row.name}`);
				if (held) quarantineTest(page, held);
				return restores(page, row);
			});
}
