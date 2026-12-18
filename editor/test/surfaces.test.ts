import { describe, expect, test } from "bun:test";
import { blockSurface, type Surface } from "../src/chrome/surfaces";
import {
	A,
	B,
	C,
	KINDS,
	ORIGINS,
	actsOn,
	close,
	open,
	run,
} from "./surfaces-fixture";

describe("surfaces · every open sets the target", () => {
	for (const kind of KINDS)
		for (const origin of ORIGINS)
			test(`${kind} by ${origin}`, () => {
				const state = run(open(blockSurface(kind, B, origin)));
				expect(state).toEqual({
					kind,
					target: { kind: "block", pos: B },
					origin,
					anchor: "grip",
				});
			});

	for (const first of KINDS)
		for (const second of KINDS)
			test(`${second} replaces an open ${first} and its target`, () => {
				const state = run(
					open(blockSurface(first, A, "hotkey")),
					open(blockSurface(second, C, "grip")),
				);
				expect(state).toMatchObject({ kind: second, origin: "grip" });
				expect(actsOn(state)).toBe(C);
			});
});

describe("surfaces · every close clears", () => {
	const opened: Surface[] = [
		...KINDS.flatMap((kind) =>
			ORIGINS.map((origin) => blockSurface(kind, A, origin)),
		),
		{ kind: "inspector", pos: A, focus: true },
		{ kind: "source", pos: A, focus: false },
		{
			kind: "cell-menu",
			target: { kind: "cell", table: A, row: 1, column: 0 },
			origin: "grip",
		},
		{ kind: "language", target: { kind: "block", pos: A }, origin: "hotkey" },
	];
	for (const surface of opened)
		test(`${surface.kind}${"origin" in surface ? ` by ${surface.origin}` : ""}`, () => {
			expect(run(open(surface), close)).toBeNull();
		});

	test("close with nothing open stays closed", () => {
		expect(run(close)).toBeNull();
	});
});

describe("surfaces · the stale ⌘/ target (D1)", () => {
	for (const first of ORIGINS)
		for (const second of ORIGINS)
			test(`open X by ${first}, close, open Y by ${second} acts on Y`, () => {
				const state = run(
					open(blockSurface("menu", A, first)),
					close,
					open(blockSurface("menu", C, second)),
				);
				expect(actsOn(state)).toBe(C);
			});

	test("a · hotkey on A, close, grip on B: target B", () => {
		const state = run(
			open(blockSurface("menu", A, "hotkey")),
			close,
			open(blockSurface("menu", B, "grip")),
		);
		expect(state).toMatchObject({ origin: "grip", target: { pos: B } });
	});

	test("b · grip on A, then hotkey on B without closing: target B", () => {
		const state = run(
			open(blockSurface("menu", A, "grip")),
			open(blockSurface("menu", B, "hotkey")),
		);
		expect(state).toMatchObject({ origin: "hotkey", target: { pos: B } });
	});

	test("e · insert above, close, insert: above is unset", () => {
		const above = { ...blockSurface("insert", B, "grip"), above: true };
		const state = run(
			open(above),
			close,
			open(blockSurface("insert", B, "grip")),
		);
		expect(state && "above" in state ? state.above : undefined).toBeUndefined();
	});

	test("g · a right-click on B while the grip menu is open on A: B at the pointer", () => {
		const point = { x: 715, y: 320 };
		const state = run(
			open(blockSurface("menu", A, "grip")),
			open(blockSurface("menu", B, "pointer", point)),
		);
		expect(state).toMatchObject({ anchor: point, target: { pos: B } });
	});
});
