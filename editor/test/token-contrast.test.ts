import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";

type Rgba = [number, number, number, number];
type Theme = "light" | "dark";

const source = readFileSync(
	path.join(import.meta.dir, "../src/styles/app.css"),
	"utf8",
);

const declaration = (name: string) => {
	const match = source.match(new RegExp(`\\n\\s*${name}:\\s*([^;]+);`));
	if (!match) throw new Error(`missing token ${name}`);
	return match[1].replace(/\s+/g, " ").trim();
};

const splitPair = (value: string) => {
	const inner = value.slice("light-dark(".length, -1);
	let depth = 0;
	for (let index = 0; index < inner.length; index += 1) {
		if (inner[index] === "(") depth += 1;
		if (inner[index] === ")") depth -= 1;
		if (inner[index] === "," && depth === 0)
			return [inner.slice(0, index).trim(), inner.slice(index + 1).trim()];
	}
	throw new Error(`not a light-dark pair: ${value}`);
};

const parseColor = (value: string): Rgba => {
	const hex = value.match(/^#([0-9a-f]{6})$/i);
	if (hex)
		return [0, 2, 4]
			.map((at) => parseInt(hex[1].slice(at, at + 2), 16))
			.concat(1) as Rgba;
	const rgb = value.match(/^rgb\((\d+) (\d+) (\d+)(?: \/ ([\d.]+))?\)$/);
	if (!rgb) throw new Error(`unsupported color ${value}`);
	return [+rgb[1], +rgb[2], +rgb[3], rgb[4] === undefined ? 1 : +rgb[4]];
};

const token = (name: string, theme: Theme) => {
	const value = declaration(name);
	if (!value.startsWith("light-dark(")) return parseColor(value);
	return parseColor(splitPair(value)[theme === "light" ? 0 : 1]);
};

const over = (top: Rgba, bottom: Rgba): Rgba => {
	const alpha = top[3];
	return [0, 1, 2]
		.map((channel) => top[channel] * alpha + bottom[channel] * (1 - alpha))
		.concat(1) as Rgba;
};

const luminance = ([red, green, blue]: Rgba) => {
	const linear = (channel: number) => {
		const value = channel / 255;
		return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
};

const contrast = (top: Rgba, bottom: Rgba) => {
	const [high, low] = [luminance(over(top, bottom)), luminance(bottom)].sort(
		(left, right) => right - left,
	);
	return (high + 0.05) / (low + 0.05);
};

const PAGE: Record<Theme, Rgba> = {
	light: [243, 241, 230, 1],
	dark: [0, 0, 0, 1],
};

const surface = (name: "popover" | "page", theme: Theme) =>
	name === "page" ? PAGE[theme] : token("--popover", theme);

const rows: [string, "popover" | "page", Theme, number, number][] = [
	["--muted-foreground", "popover", "light", 4.76, 4.5],
	["--muted-foreground", "popover", "dark", 5.6, 4.5],
	["--muted-foreground", "page", "light", 4.61, 4.5],
	["--postkit-muted-on-background", "page", "light", 5.53, 4.5],
	["--postkit-muted-on-background", "page", "dark", 7.3, 4.5],
	["--ring", "popover", "light", 4.18, 3],
	["--ring", "page", "light", 3.69, 3],
	["--ring", "popover", "dark", 9.27, 3],
	["--ring", "page", "dark", 12.87, 3],
	["--destructive", "popover", "light", 6.57, 4.5],
	["--destructive", "popover", "dark", 5.43, 4.5],
	["--postkit-success", "popover", "light", 5.12, 4.5],
	["--postkit-success", "popover", "dark", 8.3, 4.5],
	["--postkit-warning", "popover", "light", 5.19, 4.5],
	["--postkit-warning", "popover", "dark", 8.22, 4.5],
];

describe("token contrast (00 §3.1)", () => {
	for (const [name, on, theme, expected, floor] of rows)
		test(`${name} on ${on} (${theme}) is about ${expected}:1`, () => {
			const ratio = contrast(token(name, theme), surface(on, theme));
			expect(ratio).toBeGreaterThanOrEqual(floor);
			expect(Math.abs(ratio - expected)).toBeLessThan(0.12);
		});

	for (const theme of ["light", "dark"] as const)
		test(`pressed inset passes 3:1 against the --postkit-on fill (${theme})`, () => {
			const pressed = over(
				token("--postkit-on", theme),
				surface("popover", theme),
			);
			expect(contrast(token("--ring", theme), pressed)).toBeGreaterThanOrEqual(
				3,
			);
		});

	for (const [theme, expected] of [
		["light", 1.23],
		["dark", 1.7],
	] as const)
		test(`the --postkit-on fill is decoration at about ${expected}:1 (${theme})`, () => {
			const base = surface("popover", theme);
			const ratio = contrast(token("--postkit-on", theme), base);
			expect(Math.abs(ratio - expected)).toBeLessThan(0.12);
		});

	for (const theme of ["light", "dark"] as const)
		test(`hover is a visible step and lighter than pressed (${theme})`, () => {
			const base = surface("popover", theme);
			const hover = contrast(token("--postkit-hover", theme), base);
			expect(hover).toBeGreaterThan(theme === "light" ? 1.12 : 1.28);
			expect(token("--postkit-hover", theme)[3]).toBe(
				theme === "light" ? 0.06 : 0.1,
			);
		});

	test("radii are explicit role values, not derived from --radius", () => {
		for (const [step, px] of [
			["sm", 4],
			["md", 6],
			["lg", 8],
			["xl", 10],
		] as const)
			expect(declaration(`--radius-${step}`)).toBe(`${px}px`);
	});

	test("z-index layers ascend in the documented order", () => {
		const layers = [
			"content",
			"chrome",
			"toolbar",
			"panel",
			"bar",
			"popover",
			"dialog",
			"toast",
			"tooltip",
		].map((layer) => Number(declaration(`--postkit-z-${layer}`)));
		expect(layers).toEqual([1, 10, 20, 30, 40, 50, 60, 70, 80]);
	});

	test("disabled is 50% everywhere (K28)", () => {
		expect(declaration("--postkit-disabled-opacity")).toBe("50%");
	});
});
