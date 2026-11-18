import { expect, type Page, type TestInfo } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { GOLDENS, goldenState, relativeGolden } from "./goldens";

const gate = () => process.env.E2E_GATE === "1";
export const pixelsSkipped = () => process.env.E2E_SYSTEM_CHROMIUM === "1";

const shortcutsOf = (page: Page, selectors: string[]) =>
	page.evaluate(
		(roots) =>
			Array.from(document.querySelectorAll("[aria-keyshortcuts]"))
				.filter((element) => element.closest(roots))
				.map(
					(element) =>
						`- "${element.getAttribute("aria-label") ?? element.textContent?.trim()}": ${element.getAttribute("aria-keyshortcuts")}`,
				),
		selectors.join(","),
	);

export const ariaOf = async (page: Page, selectors: string[]) => {
	const parts: string[] = [];
	for (const selector of selectors) {
		const snapshot = (await page.locator(selector).first().ariaSnapshot())
			.split("\n")
			.map((line) => line.replace(/^ +/, (indent) => indent + indent))
			.join("\n");
		parts.push(selectors.length > 1 ? `# ${selector}\n${snapshot}` : snapshot);
	}
	const shortcuts = await shortcutsOf(page, selectors);
	if (shortcuts.length)
		parts.push(`# aria-keyshortcuts\n${shortcuts.join("\n")}`);
	return `${parts.join("\n")}\n`;
};

const writeExpectation = async (file: string, text: string) => {
	await mkdir(path.dirname(file), { recursive: true });
	await writeFile(file, text);
};

export const checkAria = async (
	page: Page,
	info: TestInfo,
	selectors: string[],
	golden: string,
) => {
	const file = path.join(GOLDENS, golden);
	const actual = await ariaOf(page, selectors);
	const mode = info.config.updateSnapshots;
	const expected = existsSync(file) ? readFileSync(file, "utf8") : null;
	if (expected === null) {
		if (mode === "none") {
			expect.soft(expected, `no ARIA snapshot at ${golden}`).not.toBeNull();
			return;
		}
		await writeExpectation(file, actual);
		if (mode === "missing")
			expect
				.soft(null, `ARIA snapshot ${golden} did not exist, wrote it`)
				.toBe(golden);
		return;
	}
	if (expected !== actual && (mode === "all" || mode === "changed")) {
		await writeExpectation(file, actual);
		return;
	}
	expect.soft(actual, `ARIA snapshot ${golden}`).toBe(expected);
};

export const screenshotPath = (info: TestInfo, segments: string[]) =>
	(
		info.snapshotPath as (
			...args: [...string[], { kind: "screenshot" }]
		) => string
	)(...segments, { kind: "screenshot" });

export const recordApproval = (info: TestInfo, file: string) => {
	const { state, sha256 } = goldenState(file);
	const relative = relativeGolden(file);
	info.annotations.push({
		type: "golden",
		description: `${relative} ${sha256 ?? "missing"}`,
	});
	if (state === "approved") return;
	info.annotations.push({ type: "unapproved", description: relative });
	if (gate())
		expect.soft(state, `unapproved golden: ${relative}`).toBe("approved");
};

export const ariaFile = (id: string, state: string) =>
	path.join(GOLDENS, id, `${state}.aria.yml`);
