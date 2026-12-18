import { describe, expect, test } from "bun:test";
import { difference, matchFrame } from "./match";

const flat = (value: number, length = 16) => new Uint8Array(length).fill(value);

describe("difference", () => {
	test("is the mean absolute difference", () => {
		expect(difference(flat(10), flat(10))).toBe(0);
		expect(difference(flat(10), flat(14))).toBe(4);
	});
});

describe("matchFrame", () => {
	const window = [flat(20), flat(40), flat(60), flat(80), flat(100)];

	test("confirms the expected frame when it is the closest", () => {
		expect(matchFrame(flat(61), window, 2)).toEqual({
			pick: 2,
			differences: [41, 21, 1, 19, 39],
		});
	});

	test("keeps the expected frame when a neighbour only ties it", () => {
		const still = [flat(50), flat(50), flat(51)];
		expect(matchFrame(flat(50), still, 2).pick).toBe(2);
	});

	test("names the neighbour that matches better", () => {
		expect(matchFrame(flat(79), window, 2).pick).toBe(3);
	});

	test("finds no frame when nothing in the window looks alike", () => {
		expect(matchFrame(flat(200), window, 2).pick).toBeNull();
	});

	test("finds no frame in an empty window", () => {
		expect(matchFrame(flat(50), [], 0).pick).toBeNull();
	});
});
