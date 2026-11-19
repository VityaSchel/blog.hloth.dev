import { describe, expect, test } from "bun:test";
import {
	CONTENT_CHANGED_EVENT,
	classifyReload,
	invalidatedAt,
	isContentPath,
} from "$editor/server/reload-classifier";

const now = 1_000_000;
const fullReload = { type: "full-reload", path: "*" };

describe("content paths", () => {
	test("post files, the data store and generated content modules count", () => {
		expect(isContentPath("/repo", "/repo/src/content/blog/x/index.mdx")).toBe(
			true,
		);
		expect(isContentPath("/repo", "/repo/.astro/data-store.json")).toBe(true);
		expect(isContentPath("/repo", "/repo/.astro/content-assets.mjs")).toBe(
			true,
		);
		expect(isContentPath("/repo", "/repo/src/editor/Editor.svelte")).toBe(
			false,
		);
	});
});

describe("data-store invalidation time", () => {
	test("an HMR invalidation counts, as Astro 7 marks the store with isHmr", () => {
		expect(
			invalidatedAt({ lastHMRTimestamp: now, lastInvalidationTimestamp: 0 }),
		).toBe(now);
	});

	test("the later of the HMR and plain invalidation wins", () => {
		expect(
			invalidatedAt({
				lastHMRTimestamp: now - 900,
				lastInvalidationTimestamp: now - 10,
			}),
		).toBe(now - 10);
	});

	test("a store module that is not loaded yet has no time", () => {
		expect(invalidatedAt(undefined)).toBeUndefined();
	});

	test("an HMR-marked store turns the next full reload into the custom event", () => {
		const replaced = classifyReload(fullReload, {
			dataStoreInvalidatedAt: invalidatedAt({
				lastHMRTimestamp: now - 30,
				lastInvalidationTimestamp: 0,
			}),
			pendingContentUntil: 0,
			now,
		});
		expect(replaced.event).toBe(CONTENT_CHANGED_EVENT);
	});
});

describe("full reload classification", () => {
	test("a reload right after a data-store invalidation becomes the custom event", () => {
		const replaced = classifyReload(fullReload, {
			dataStoreInvalidatedAt: now - 20,
			pendingContentUntil: 0,
			now,
		});
		expect(replaced).toEqual({
			type: "custom",
			event: CONTENT_CHANGED_EVENT,
			data: { path: "*" },
		});
	});

	test("a path-less reload during the pending window is also replaced", () => {
		const replaced = classifyReload(
			{ type: "full-reload" },
			{
				dataStoreInvalidatedAt: undefined,
				pendingContentUntil: now + 500,
				now,
			},
		);
		expect(replaced.event).toBe(CONTENT_CHANGED_EVENT);
		expect(replaced.data).toEqual({ path: null });
	});

	test("an unrelated reload passes through untouched", () => {
		const context = {
			dataStoreInvalidatedAt: now - 5000,
			pendingContentUntil: 0,
			now,
		};
		expect(classifyReload(fullReload, context)).toBe(fullReload);
	});

	test("non-reload payloads are never touched", () => {
		const update = { type: "update" };
		expect(
			classifyReload(update, {
				dataStoreInvalidatedAt: now,
				pendingContentUntil: now + 1,
				now,
			}),
		).toBe(update);
	});
});
