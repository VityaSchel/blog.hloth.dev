import { expect, test, type Page, type TestInfo } from "@playwright/test";
import {
	ariaName,
	galleryPlan,
	THEMES,
	type PlannedState,
	type PlannedStory,
	type Theme,
	type Width,
} from "blog.hloth.dev-editor/src/gallery/registry.ts";
import {
	captureBox,
	clipOf,
	openStory,
	resize,
	settle,
	showState,
	switchTheme,
} from "../helpers/gallery-page";
import {
	checkAria,
	flatStyle,
	pixelsSkipped,
	recordApproval,
	screenshotPath,
} from "../helpers/gallery-checks";
import { runActions } from "../helpers/gallery-actions";
import { expectInvariants, formatViolations } from "../helpers/invariants";
import { GOLDENS } from "../helpers/goldens";

const pixels = (info: TestInfo) => info.project.name === "gallery";
const widthsFor = (info: TestInfo, state: PlannedState): Width[] =>
	pixels(info) ? state.widths : [720];
const themesFor = (info: TestInfo): Theme[] =>
	pixels(info) ? THEMES : ["light"];

const shoot = async (
	page: Page,
	info: TestInfo,
	story: PlannedStory,
	state: PlannedState,
	combo: { width: Width; theme: Theme },
) => {
	const label = `${story.id}/${state.name} at ${combo.width} ${combo.theme}`;
	const box = await captureBox(page, story.capture);
	const excused = await expectInvariants(page, story.capture, label, {
		...story.waive,
		...state.waive,
	});
	for (const violation of excused)
		info.annotations.push({
			type: "waived",
			description: `${label}: ${formatViolations([violation])}`,
		});
	if (combo.width === 720 && combo.theme === "light") {
		const golden = ariaName(story.id, state.name);
		await checkAria(page, info, story.capture, golden);
		recordApproval(info, `${GOLDENS}/${golden}`);
	}
	if (!pixels(info) || state.ariaOnly) return;
	if (pixelsSkipped()) {
		info.annotations.push({
			type: "golden-skipped",
			description: `E2E_SYSTEM_CHROMIUM=1: ${label} not compared, a different binary draws different pixels`,
		});
		return;
	}
	const segments = [
		story.id,
		`${state.name}.${combo.width}.${combo.theme}.png`,
	];
	await expect.soft(page).toHaveScreenshot(segments, {
		clip: clipOf(box, combo.width),
		mask: (state.masks ?? story.masks).map((selector) =>
			page.locator(selector),
		),
		stylePath: flatStyle(info, state.flatten),
		maxDiffPixelRatio: story.maxDiffPixelRatio,
	});
	recordApproval(info, screenshotPath(info, segments));
};

const view = (story: PlannedStory) =>
	test(`${story.id} @view`, async ({ page }, info) => {
		await openStory(page, story.id, story.states[0].name, "light");
		for (const state of story.states)
			for (const width of widthsFor(info, state)) {
				await resize(page, width);
				await switchTheme(page, "light");
				await showState(page, state.name);
				await settle(page);
				await runActions(page, state.actions);
				for (const theme of themesFor(info)) {
					await switchTheme(page, theme);
					await settle(page);
					await shoot(page, info, story, state, { width, theme });
				}
			}
	});

const scene = (story: PlannedStory, state: PlannedState) =>
	test(`${story.id} › ${state.name}`, async ({ page }, info) => {
		for (const width of widthsFor(info, state)) {
			await resize(page, width);
			await openStory(page, story.id, state.name, "light");
			await settle(page);
			await runActions(page, state.actions);
			for (const theme of themesFor(info)) {
				await switchTheme(page, theme);
				await settle(page);
				await shoot(page, info, story, state, { width, theme });
			}
		}
	});

test.describe.configure({ mode: "parallel" });

for (const story of galleryPlan())
	if (story.kind === "view") view(story);
	else for (const state of story.states) scene(story, state);
