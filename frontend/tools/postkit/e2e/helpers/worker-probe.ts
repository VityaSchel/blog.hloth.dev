import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Page } from "@playwright/test";
import { contentDirectory } from "./paths";

export type ProbeRecord = {
	renderMs: number[];
	readyMs: number[];
	saveMs: number[];
	foreign: string[];
	navigations: number;
};

const recordWatchMessages = () => {
	const log: { slug: string; origin: string }[] = [];
	Object.assign(window, { __probeWatch: log });
	const Native = window.EventSource;
	window.EventSource = class extends Native {
		constructor(url: string | URL, init?: EventSourceInit) {
			super(url, init);
			const slug = new URL(String(url), location.href).searchParams.get("slug");
			this.addEventListener("message", (event) => {
				const { origin } = JSON.parse((event as MessageEvent).data);
				log.push({ slug: slug ?? "", origin });
			});
		}
	};
};

export const readWorkerPost = (slug: string) =>
	readFile(path.join(contentDirectory(slug), "index.mdx"), "utf8");

export const probePage = async (page: Page, slug: string) => {
	await page.addInitScript(recordWatchMessages);
	const record: ProbeRecord = {
		renderMs: [],
		readyMs: [],
		saveMs: [],
		foreign: [],
		navigations: 0,
	};
	const started = new Map<object, number>();
	page.on("request", (request) => {
		if (request.url().includes("/_editor/render"))
			started.set(request, Date.now());
	});
	page.on("requestfinished", (request) => {
		const at = started.get(request);
		if (at !== undefined) record.renderMs.push(Date.now() - at);
	});
	page.on("framenavigated", (frame) => {
		if (frame === page.mainFrame()) record.navigations++;
	});
	const collectWatch = async () => {
		const log = await page.evaluate(
			() =>
				(
					window as unknown as {
						__probeWatch: { slug: string; origin: string }[];
					}
				).__probeWatch,
		);
		for (const { slug: seen, origin } of log)
			if (seen !== slug || origin !== "self")
				record.foreign.push(`${seen}:${origin}`);
	};
	return { record, collectWatch };
};
