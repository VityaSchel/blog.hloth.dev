import { expect, test, type Page } from "@playwright/test";
import type { ContractContext } from "../run";
import {
	releaseEditor,
	settleFrames,
	waitForRenders,
	waitForSaved,
} from "../../helpers/editor";
import { useFixture } from "../../helpers/fixture";
import { buildSdrClip, pickVideo } from "../../helpers/hdr-poster";
import { ANCHOR, shownVideo, videoSettings, type Uploaded } from "./page";

const CAPTIONS = [
	{
		kind: "an emoji",
		text: "What is Claude cooking bro",
		caption: `What is Claude cooking bro <Emoji icon="smile" />`,
	},
	{
		kind: "an inline picture",
		text: "its okey",
		caption: "its okey ![a grinning face](./f0a77f269fae089b.avif), quiet",
	},
];
type Caption = (typeof CAPTIONS)[number];

const tagEnd = ({ identifiers }: Uploaded) =>
	`poster={${identifiers[2]}} alt=""`;

const reopenWith = async (page: Page, source: string) => {
	const fixture = useFixture("markdown");
	await releaseEditor(page);
	await fixture.write(source);
	await page.unroute("**/_editor/save");
	await fixture.open(page);
	await waitForRenders(page);
	await expect.poll(fixture.readDisk).toBe(source);
};

const expectRows = async (
	page: Page,
	result: Uploaded,
	{ kind, text }: Caption,
) => {
	const figure = page.locator(
		`.postkit-content > figure[data-component="Video"]`,
		{ hasText: text },
	);
	await figure.scrollIntoViewIfNeeded();
	const video = shownVideo(page, result);
	await expect(video).toHaveCount(1, { timeout: 30_000 });
	const poster = String(await video.getAttribute("poster"));
	await expect(
		figure.locator("figcaption img"),
		`the caption draws ${kind}`,
	).toHaveCount(1);
	const dialog = await videoSettings(page, video);
	for (const [prop, file] of [
		["src", result.files[0]],
		["srcHvc1", result.files[1]],
		["poster", result.files[2]],
	]) {
		const row = dialog.locator(
			`[data-asset-field][aria-labelledby="postkit-field-${prop}-label"]`,
		);
		await expect(row, `${prop} names its own file`).toContainText(file);
		await expect(
			row.locator("img"),
			`${prop} shows the poster beside ${kind}`,
		).toHaveAttribute("src", poster);
	}
	await settleFrames(page);
	await page.keyboard.press("Escape");
};

export const captionPictures = async ({ page, readDisk }: ContractContext) => {
	test.setTimeout(300_000);
	const result = await pickVideo(page, await buildSdrClip(), ANCHOR);
	await waitForSaved(page);
	await expect.poll(readDisk).toContain(result.files[2]);
	const bare = await readDisk();
	const end = tagEnd(result);
	expect(bare.split(`${end} />`)).toHaveLength(2);
	for (const entry of CAPTIONS) {
		await reopenWith(
			page,
			bare.replace(`${end} />`, () => `${end}>\n\t${entry.caption}\n</Video>`),
		);
		await expectRows(page, result, entry);
	}
};
