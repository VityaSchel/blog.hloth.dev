import { describe, expect, test } from "bun:test";
import {
	blockSurface,
	type Surface,
	type SurfaceEvent,
} from "../src/chrome/surfaces";
import { A, B, C, actsOn, change, mapped, open, run } from "./surfaces-fixture";
import { paragraph } from "./doc-fixture";

describe("surfaces · mapping through document changes", () => {
	const engines = ["transaction", "node identity"];

	test("c · deleting the target closes the surface", () => {
		const { mappings } = change((state) => state.tr.delete(B, C));
		mappings.forEach((mapping, index) =>
			expect({
				engine: engines[index],
				state: run(open(blockSurface("menu", B, "hotkey")), mapped(mapping)),
			}).toEqual({ engine: engines[index], state: null }),
		);
	});

	test("c · deleting a range around the target closes the surface", () => {
		const { mappings } = change((state) => state.tr.delete(0, 12));
		for (const mapping of mappings)
			expect(
				run(open(blockSurface("menu", B, "grip")), mapped(mapping)),
			).toBeNull();
	});

	test("c · joining the target into the block above closes the surface", () => {
		const { mappings } = change((state) => state.tr.join(B));
		for (const mapping of mappings)
			expect(
				run(open(blockSurface("menu", B, "grip")), mapped(mapping)),
			).toBeNull();
	});

	test("d · inserting a block above maps the target to its new position", () => {
		const { mappings, tr } = change((state) =>
			state.tr.insert(B, paragraph("x")),
		);
		for (const mapping of mappings) {
			const state = run(
				open(blockSurface("menu", B, "hotkey")),
				mapped(mapping),
			);
			expect(actsOn(state)).toBe(B + 3);
			expect(tr.doc.nodeAt(actsOn(state)!)?.textContent).toBe("bb");
		}
	});

	test("typing in another block keeps the target where it is", () => {
		const { mappings } = change((state) => state.tr.insertText("z", C + 1));
		for (const mapping of mappings)
			expect(
				actsOn(run(open(blockSurface("menu", B, "grip")), mapped(mapping))),
			).toBe(B);
	});

	test("f · a range survives a mapping that keeps both ends", () => {
		const { mappings } = change((state) => state.tr.insert(0, paragraph("x")));
		const range: Surface = {
			kind: "menu",
			target: { kind: "range", from: B, to: 12 },
			origin: "block-mode",
			anchor: "grip",
		};
		for (const mapping of mappings)
			expect(run(open(range), mapped(mapping))).toMatchObject({
				target: { kind: "range", from: B + 3, to: 15 },
			});
	});

	test("a range whose blocks are all deleted closes", () => {
		const { mappings } = change((state) => state.tr.delete(B, 12));
		const range: Surface = {
			kind: "menu",
			target: { kind: "range", from: B, to: 12 },
			origin: "block-mode",
			anchor: "grip",
		};
		for (const mapping of mappings)
			expect(run(open(range), mapped(mapping))).toBeNull();
	});

	test("panels keep their position through a mapping", () => {
		const { mappings } = change((state) => state.tr.insert(0, paragraph("x")));
		const inspector: Surface = { kind: "inspector", pos: B, focus: false };
		for (const mapping of mappings)
			expect(run(open(inspector), mapped(mapping))).toEqual(inspector);
	});
});

describe("surfaces · target-gone", () => {
	test("closes block and cell surfaces", () => {
		const gone: SurfaceEvent = { type: "target-gone" };
		expect(run(open(blockSurface("menu", A, "grip")), gone)).toBeNull();
		expect(run(open(blockSurface("insert", A, "hotkey")), gone)).toBeNull();
		expect(
			run(
				open({
					kind: "cell-menu",
					target: { kind: "cell", table: A, row: 0, column: 1 },
					origin: "hotkey",
				}),
				gone,
			),
		).toBeNull();
	});

	test("leaves the Inspector and the source dialog open", () => {
		const source: Surface = { kind: "source", pos: A, focus: false };
		expect(run(open(source), { type: "target-gone" })).toEqual(source);
	});
});
