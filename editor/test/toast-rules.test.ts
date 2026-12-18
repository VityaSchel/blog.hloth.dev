import { describe, expect, test } from "bun:test";
import { errorCause } from "../src/media/error-causes";
import * as catalog from "../src/feedback/toast-catalog";
import {
	createToasts,
	DESCRIPTION_LIMIT,
	TITLE_LIMIT,
} from "../src/feedback/toast-catalog";
import { IMAGEIO, LOG, NAMES, SERVER, setup, sink } from "./toast-fixture";

describe("toast catalog content rules", () => {
	const everyRow = () => {
		const { fake, toasts } = setup();
		NAMES.forEach((name, index) => {
			const batch = `n${index}`;
			toasts.uploadAdded({ batch: `${batch}a`, name, show: () => undefined });
			for (const failure of [IMAGEIO, SERVER])
				toasts.uploadFailed({
					batch: `${batch}${failure.http ?? "d"}`,
					cause: errorCause(failure, name),
					retry: () => undefined,
					show: () => undefined,
					log: LOG,
				});
		});
		toasts.uploadsAdded({ batch: "m", count: 12 });
		toasts.uploadsProgress({
			batch: "p",
			current: 10,
			total: 12,
			stage: "HDR · 1 of 3 sizes",
			fraction: 0.5,
		});
		toasts.uploadFailed({
			batch: "raw",
			cause: {
				title: `Couldn't add ${NAMES[2]}`,
				cause: `${LOG}\n${"x".repeat(200)}`,
				retryable: false,
				actions: [],
			},
		});
		toasts.saveRetrying(LOG);
		toasts.saveOffline();
		toasts.headerSaveFailed();
		return [...fake.shown.values()];
	};

	test("every title fits the 2-line clamp and every description the 3-line clamp", () => {
		for (const row of everyRow()) {
			expect(row.title.length).toBeLessThanOrEqual(TITLE_LIMIT);
			expect(row.description?.length ?? 0).toBeLessThanOrEqual(
				DESCRIPTION_LIMIT,
			);
		}
	});

	test("no title or description carries a path; the raw log goes to Details", () => {
		for (const row of everyRow())
			for (const text of [row.title, row.description ?? ""])
				expect(text).not.toMatch(/\/var\/folders|\/opt\/homebrew|\/Users\//);
	});

	test("every action resolves to a callable; Details and the progress Show keep the toast", () => {
		for (const row of everyRow())
			for (const action of row.actions) {
				expect(typeof action.run).toBe("function");
				const opensElsewhere =
					action.label === "Details" ||
					(action.label === "Show" && row.kind === "loading");
				expect(action.keep === true).toBe(opensElsewhere);
			}
	});

	test("the catalog has no deletion, cancel or not-added row", () => {
		const names = Object.keys(createToasts(sink()));
		for (const banned of [
			"deletedBlocks",
			"removedItems",
			"uploadCancelled",
			"uploadsNotAdded",
			"linkCopied",
		])
			expect(names).not.toContain(banned);
		expect(
			Object.keys(catalog).filter((name) =>
				/delete|cancel|notAdded/i.test(name),
			),
		).toEqual([]);
		const ids = everyRow().map(({ id }) => id);
		expect(ids.some((id) => /^delete/.test(id))).toBe(false);
	});
});
