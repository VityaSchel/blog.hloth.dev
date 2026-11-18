import { describe, expect, test } from "bun:test";
import { rowExtendBar } from "../src/chrome/table-bars";

const reach = (hit: string) =>
	Object.fromEntries(
		Array.from(hit.matchAll(/--postkit-hit-(up|down): (-?\d+)px/g)).map(
			([, side, value]) => [side, Number(value)],
		),
	);

describe("add-row bar", () => {
	test("keeps its hit area below the table when there is room", () => {
		const bar = rowExtendBar(60, false);
		expect(bar.height).toBe(16);
		expect(reach(bar.hit)).toEqual({ up: 1, down: 8 });
	});

	test("borrows the last row's padding to reach 24px when a block follows closely", () => {
		const bar = rowExtendBar(16, false);
		const { up, down } = reach(bar.hit);
		expect(bar.height).toBe(12);
		expect(bar.height + up + down).toBe(24);
		expect(up).toBeLessThanOrEqual(10);
		expect(2 + bar.height + down).toBeLessThanOrEqual(16);
	});

	test("has no hit area when there is no room and no drag", () => {
		const bar = rowExtendBar(4, false);
		expect(bar.height).toBe(0);
		expect(reach(bar.hit)).toEqual({ up: -2, down: -1 });
	});
});
