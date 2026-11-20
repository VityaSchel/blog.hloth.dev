import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { frontendRoot } from "../../helpers/paths";
import { mockMedia } from "../../helpers/upload-mock";
import { choose } from "./page";
import { armChooser } from "../../helpers/file-chooser";

const PNG = readFileSync(path.join(frontendRoot, "public/favicon-96x96.png"));
const PICKED = ["IMG_10", "a", "IMG_2"];

const stemOf = (name: string) => name.replace(/\.[^.]+$/, "");

export const pickThree = async (page: Page, label: "Image" | "Carousel") => {
	const media = await mockMedia(page);
	const { picked: chooser } = await armChooser(page);
	await choose(page, label);
	await (
		await chooser
	).setFiles(
		PICKED.map((stem) => ({
			name: `${stem}.png`,
			mimeType: "image/png",
			buffer: PNG,
		})),
	);
	for (let sent = 0; sent < PICKED.length; sent += 1) {
		await expect.poll(() => media.pending().length).toBeGreaterThan(0);
		const stem = stemOf(media.pending()[0]);
		await media.respond({
			status: "ok",
			files: [`${stem}.avif`],
			identifiers: [stem],
		});
	}
};
