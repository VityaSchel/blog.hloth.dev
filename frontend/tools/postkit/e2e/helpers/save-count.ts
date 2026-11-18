import type { Page } from "@playwright/test";
import { stat } from "node:fs/promises";
import { realFile } from "./real-post";

const signature = async () => {
	const info = await stat(realFile).catch(() => null);
	return info ? `${info.ino}:${info.mtimeMs}:${info.size}` : "";
};

type SaveCounter = {
	posts: () => number;
	writes: () => number;
	stop: () => void;
};

export const countSaves = async (page: Page): Promise<SaveCounter> => {
	let posts = 0;
	let writes = 0;
	let last = await signature();
	let running = true;
	const onRequest = (request: { url: () => string; method: () => string }) => {
		if (request.method() === "POST" && request.url().includes("/_editor/save"))
			posts += 1;
	};
	page.on("request", onRequest);
	void (async () => {
		while (running) {
			const next = await signature();
			if (next !== last) writes += 1;
			last = next;
			await new Promise((resolve) => setTimeout(resolve, 5));
		}
	})();
	const stop = () => {
		running = false;
		page.off("request", onRequest);
	};
	page.once("close", stop);
	return { posts: () => posts, writes: () => writes, stop };
};
