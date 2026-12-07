import { describe, expect, test } from "bun:test";
import type { PreviewResult } from "../src/api";
import { PreviewStore } from "../src/previews/store";
import type { PreviewTarget } from "../src/previews/targets";

const VIDEO: PreviewTarget = {
	name: "Embed",
	url: "https://www.youtube.com/watch?v=abcdefghijk",
};

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const controlled = () => {
	const asked: PreviewTarget[] = [];
	const answers: ((result: PreviewResult) => void)[] = [];
	const post = (target: PreviewTarget) => {
		asked.push(target);
		return new Promise<PreviewResult>((resolve) => answers.push(resolve));
	};
	return {
		asked,
		answer: (result: PreviewResult) => answers.shift()!(result),
		post,
	};
};

describe("PreviewStore", () => {
	test("one URL is fetched once at a time", () => {
		const site = controlled();
		const store = new PreviewStore(site.post, 10);
		store.request(VIDEO);
		store.request(VIDEO);
		store.request(VIDEO, false);
		expect(site.asked).toHaveLength(1);
		expect(store.pending()).toBe(1);
	});

	test("a fetch stays quiet for a moment, then reads as fetching", async () => {
		const site = controlled();
		const store = new PreviewStore(site.post, 10);
		store.request(VIDEO);
		expect(store.stateOf(VIDEO)).toEqual({ status: "starting" });
		await pause(20);
		expect(store.stateOf(VIDEO)).toEqual({ status: "fetching" });
	});

	test("a landed preview clears the state and tells the watchers", async () => {
		const site = controlled();
		const store = new PreviewStore(site.post, 10);
		const heard: [string, boolean][] = [];
		store.watch((key, landed) => heard.push([key, landed]));
		store.request(VIDEO);
		site.answer({ status: "fetched" });
		await pause(0);
		expect(store.stateOf(VIDEO)).toBeUndefined();
		expect(store.pending()).toBe(0);
		expect(heard.at(-1)).toEqual([`Embed ${VIDEO.url}`, true]);
	});

	test("a failure keeps its cause until a retry, which shows fetching at once", async () => {
		const site = controlled();
		const store = new PreviewStore(site.post, 10);
		store.request(VIDEO);
		site.answer({ status: "failed", message: "The site answered 503." });
		await pause(0);
		expect(store.stateOf(VIDEO)).toEqual({
			status: "failed",
			message: "The site answered 503.",
		});
		expect(store.pending()).toBe(0);
		store.request(VIDEO, false);
		expect(store.stateOf(VIDEO)).toEqual({ status: "fetching" });
		expect(site.asked).toHaveLength(2);
	});

	test("an answer that needs no preview lands nothing", async () => {
		const site = controlled();
		const store = new PreviewStore(site.post, 10);
		const heard: boolean[] = [];
		store.watch((_, landed) => heard.push(landed));
		store.request(VIDEO);
		site.answer({ status: "none" });
		await pause(0);
		expect(heard.at(-1)).toBe(false);
	});
});
