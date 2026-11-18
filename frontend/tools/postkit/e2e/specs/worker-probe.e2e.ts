import { expect, test } from "@playwright/test";
import { openEditor, waitForRenders, waitForSaved } from "../helpers/editor";
import { typeAtFixtureEnd } from "../helpers/disk";
import { probePage, readWorkerPost } from "../helpers/worker-probe";
import { workerSlug } from "../helpers/worker-slugs";

test.describe.configure({ mode: "parallel" });

const TESTS = Number(process.env.E2E_PROBE_TESTS ?? 8);
const CYCLES = 3;

for (let run = 0; run < TESTS; run++)
	test(`worker probe ${run}`, async ({ page }, testInfo) => {
		const slug = workerSlug(testInfo.parallelIndex);
		const { record, collectWatch } = await probePage(page, slug);
		for (let cycle = 0; cycle < CYCLES; cycle++) {
			const token = `w${testInfo.parallelIndex}r${run}c${cycle}`;
			const opened = Date.now();
			await openEditor(page, slug);
			await waitForRenders(page);
			record.readyMs.push(Date.now() - opened);
			const typed = Date.now();
			await typeAtFixtureEnd(page, ` ${token}`);
			await waitForSaved(page);
			record.saveMs.push(Date.now() - typed);
			await expect.poll(() => readWorkerPost(slug)).toContain(token);
			await collectWatch();
		}
		testInfo.annotations.push({
			type: "probe",
			description: JSON.stringify(record),
		});
		expect(record.foreign).toEqual([]);
		expect(record.navigations).toBe(CYCLES);
	});
