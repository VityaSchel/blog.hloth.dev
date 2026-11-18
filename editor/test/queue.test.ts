import { afterAll, describe, expect, test } from "bun:test";
import "./dom";
import { RenderQueue } from "../src/render/queue";

type Observed = { element: Element; callback: IntersectionObserverCallback };
const observed: Observed[] = [];
class FakeObserver {
	constructor(private callback: IntersectionObserverCallback) {}
	observe(element: Element) {
		observed.push({ element, callback: this.callback });
	}
	unobserve() {}
	disconnect() {}
}
const original = {
	fetch: globalThis.fetch,
	IntersectionObserver: globalThis.IntersectionObserver,
	requestAnimationFrame: globalThis.requestAnimationFrame,
};
afterAll(() => Object.assign(globalThis, original));

Object.assign(globalThis, {
	IntersectionObserver: FakeObserver,
	requestAnimationFrame: (callback: FrameRequestCallback) =>
		setTimeout(() => callback(0), 0),
});

const calls: { items: { key: string; name: string }[] }[] = [];
globalThis.fetch = (async (_url: string, init: RequestInit) => {
	const body = JSON.parse(String(init.body)) as {
		items: { key: string; name: string }[];
	};
	calls.push(body);
	await new Promise((resolve) => setTimeout(resolve, 5));
	const results = Object.fromEntries(
		body.items.map((item) => [
			item.key,
			{ status: "ok", html: `<div>${item.name}</div>` },
		]),
	);
	return Response.json({ results });
}) as typeof fetch;

describe("the render queue", () => {
	test("requests issued in one frame travel as one batch and identical ones share a result", async () => {
		const queue = new RenderQueue("drafts/x");
		const results = await Promise.all([
			queue.render({ name: "A", attributes: [] }),
			queue.render({ name: "B", attributes: [] }),
			queue.render({ name: "A", attributes: [] }),
		]);
		expect(calls.length).toBe(1);
		expect(calls[0].items.map((item) => item.name)).toEqual(["A", "B"]);
		expect(results[0]).toEqual({ status: "ok", html: "<div>A</div>" });
		expect(results[2]).toBe(results[0]);
		expect(queue.pending()).toBe(0);
	});

	test("cached requests resolve without a round trip", async () => {
		const queue = new RenderQueue("drafts/x");
		await queue.render({ name: "C", attributes: [] });
		const before = calls.length;
		await queue.render({ name: "C", attributes: [] });
		expect(calls.length).toBe(before);
	});

	test("only one batch is in flight; later requests wait for it", async () => {
		const queue = new RenderQueue("drafts/x");
		const before = calls.length;
		const first = queue.render({ name: "D", attributes: [] });
		await new Promise((resolve) => setTimeout(resolve, 1));
		const second = queue.render({ name: "E", attributes: [] });
		expect(queue.pending()).toBe(2);
		await Promise.all([first, second]);
		expect(calls.length - before).toBe(2);
	});

	test("visibility-gated requests start when their element intersects", async () => {
		const queue = new RenderQueue("drafts/x");
		const element = document.createElement("div");
		const before = calls.length;
		const outcome = queue.whenVisible(element, { name: "F", attributes: [] });
		await new Promise((resolve) => setTimeout(resolve, 5));
		expect(calls.length).toBe(before);
		const entry = observed.find((item) => item.element === element)!;
		entry.callback(
			[
				{
					isIntersecting: true,
					target: element,
				} as unknown as IntersectionObserverEntry,
			],
			{} as IntersectionObserver,
		);
		expect(await outcome).toEqual({ status: "ok", html: "<div>F</div>" });
	});
});
