import { describe, expect, test } from "bun:test";
import {
	advanceAppend,
	settleBatch,
	startAppend,
	type Member,
} from "../src/media/batch-outcome";
import { errorCause } from "../src/media/error-causes";
import {
	BAD,
	GONE,
	IMG,
	OUTCOMES,
	PDF,
	VID,
	WAIT,
	fail,
	nodeOf,
} from "./upload-batch-fixture";

describe("batch outcome table", () => {
	test.each(OUTCOMES)("%s", (_, target, members, insert, failed) => {
		const outcome = settleBatch(target, members)!;
		expect(outcome.insert).toEqual(insert);
		expect(outcome.failed.map(({ index }) => index)).toEqual(failed);
		if (insert) expect(() => nodeOf(insert).check()).not.toThrow();
	});

	test("a batch inserts nothing until every file has settled", () => {
		expect(settleBatch("gap", [IMG, WAIT, IMG])).toBeNull();
		expect(settleBatch("blank-image", [WAIT])).toBeNull();
	});

	test("each failed file gets the single-file failure row", () => {
		const members = [fail("a.heic", "x"), IMG, fail("c.avif", PDF)];
		const { failed } = settleBatch("gap", members)!;
		expect(failed).toEqual([
			{ index: 0, cause: errorCause({ message: "x", retry: false }, "a.heic") },
			{ index: 2, cause: errorCause({ message: PDF, retry: false }, "c.avif") },
		]);
	});
});

describe("appends reserve slots in pick order", () => {
	test("a file waits for every earlier file before it is placed", () => {
		const members: Member[] = [WAIT, IMG, VID];
		const first = advanceAppend(members, startAppend("carousel"));
		expect(first.steps).toEqual([]);
		members[0] = IMG;
		const second = advanceAppend(members, first);
		expect(second.steps.map(({ index }) => index)).toEqual([0, 1, 2]);
		expect(second.next).toBe(3);
	});

	test("the first done file fills a blank item and the rest append", () => {
		const progress = advanceAppend([BAD, IMG, IMG], startAppend("blank-item"));
		expect(progress.steps).toEqual([
			{ index: 1, placement: "fill" },
			{ index: 2, placement: "append" },
		]);
		expect(progress.failed.map(({ index }) => index)).toEqual([0]);
		expect(progress.blankOpen).toBe(false);
	});

	test("a carousel without a blank only appends", () => {
		const { steps } = advanceAppend([IMG, GONE, VID], startAppend("carousel"));
		expect(steps.map(({ placement }) => placement)).toEqual([
			"append",
			"append",
		]);
	});
});
