import { expect, test } from "@playwright/test";
import { scrollThrough } from "../helpers/editor";
import { probeHandles } from "../helpers/handles";
import { blockCensus, CONTAINERS } from "../helpers/handle-probe";
import { sweepContainers } from "../helpers/handle-sweep";
import { probeReport } from "../helpers/handle-report";
import { openRealPost, resetRealPost } from "../helpers/real-post";

const TOLERANCE = 2;
const MIN_BLOCKS = 110;
const SCOPES = ["blockquote", "callout", "doc", "footnotes", "list"];
const GROUPS = ["text", "lists", "quotes", "components", "code", "footnotes"];
const SWEEPS = [["list"], ["blockquote"], ["footnotes", "footnoteDefinition"]];

test.describe("real post · block handles by group", () => {
	test.beforeEach(async ({ page }) => {
		await openRealPost(page);
	});

	test.afterEach(({ page }) => resetRealPost(page));

	test("a · the real post has every block group, kind and scope the sweeps cover", async ({
		page,
	}) => {
		await scrollThrough(page);
		const census = await blockCensus(page);
		const groups = [...new Set(census.map((block) => block.group))].sort();
		const scopes = [...new Set(census.map((block) => block.scope))].sort();
		const kinds = [...new Set(census.map((block) => block.kind))].sort();
		console.log(
			`[handles] census ${census.length} blocks: ${GROUPS.map((group) => `${group} ${census.filter((block) => block.group === group).length}`).join(", ")}`,
		);
		expect(census.length).toBeGreaterThanOrEqual(MIN_BLOCKS);
		expect(groups).toEqual([...GROUPS].sort());
		expect(scopes).toEqual(expect.arrayContaining(SCOPES));
		expect(kinds).toEqual(expect.arrayContaining(["item:line", "line", "top"]));
	});

	for (const group of GROUPS)
		test(`a · every ${group} block owns exactly one handle, anchored by its kind`, async ({
			page,
		}) => {
			test.setTimeout(600_000);
			await scrollThrough(page);
			const probes = await probeHandles(page, group);
			console.log(`[handles] ${group}: probed ${probes.length} blocks`);
			expect(probes.length).toBeGreaterThan(0);
			const { wrong, offset } = probeReport(probes, TOLERANCE);
			expect({ group, wrong, offset }).toEqual({
				group,
				wrong: [],
				offset: [],
			});
		});

	for (const only of SWEEPS)
		test(`b · ${only.join(" and ")} own a handle only at their 12px left edge; their gaps resolve to the nearest child`, async ({
			page,
		}) => {
			test.setTimeout(600_000);
			expect(CONTAINERS).toEqual(expect.arrayContaining(only));
			await scrollThrough(page);
			const report = await sweepContainers(page, only);
			console.log(
				`[handles] ${only.join("+")}: ${report.samples} points, ${report.gaps} in container gaps`,
			);
			expect(report.samples).toBeGreaterThan(0);
			expect(report.gaps).toBeGreaterThan(0);
			expect(report.containers).toEqual([]);
			expect(report.misses).toEqual([]);
		});
});
