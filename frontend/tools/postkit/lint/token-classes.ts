export type Rule = "spacing" | "radius" | "color" | "z-index" | "type";

export type Finding = { rule: Rule; value: string; index: number };

export const SPACING_PX = new Set([0, 2, 4, 6, 8, 12, 16, 24, 32, 48]);
export const RADIUS_PX = new Set([0, 4, 6, 8, 10]);

const SPACING_STEPS = new Set([...SPACING_PX].map((px) => `${px / 4}`));
const RADIUS_NAMES = new Set([
	"",
	"none",
	"sm",
	"md",
	"lg",
	"xl",
	"full",
	"[inherit]",
]);
const RADIUS_SIDES = ["tl", "tr", "bl", "br", "ss", "se", "es", "ee"].concat([
	..."trblse",
]);

const SPACING =
	"(?:scroll-)?(?:p|m)[xytrblse]?|gap(?:-[xy])?|space-[xy]|scroll-(?:p|m)[xytrblse]?";
const PALETTE =
	"red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone|black|white";
const COLOR_UTILITY =
	"text|bg|border(?:-[xytrblse])?|ring(?:-offset)?|inset-ring|outline|fill|stroke|from|via|to|shadow|divide|decoration|accent|caret|placeholder";

const BEFORE = String.raw`(?<![\w\-\[\]./#$@%])`;
const TOKEN = String.raw`[^\s"'\`{}<>]*`;

const spacingPattern = new RegExp(`${BEFORE}-?(${SPACING})-(${TOKEN})`, "g");
const radiusPattern = new RegExp(`${BEFORE}rounded((?:-${TOKEN})?)`, "g");
const zPattern = new RegExp(`${BEFORE}-?z-(${TOKEN})`, "g");
const paletteColor = new RegExp(
	`${BEFORE}(?:${COLOR_UTILITY})-(?:${PALETTE})(?:-\\d{2,3})?(?:/[\\w.\\[\\]]+)?(?![\\w-])`,
	"g",
);
const arbitraryColor = new RegExp(
	`${BEFORE}(?:${COLOR_UTILITY})-\\[(?:#|rgba?\\(|hsla?\\(|oklch\\(|oklab\\(|color\\()${TOKEN}`,
	"g",
);
const hexLiteral =
	/(?<![\w&{/#$\-[])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi;
const arbitraryText = new RegExp(
	`${BEFORE}text-\\[\\d+(?:\\.\\d+)?(?:px|rem)\\]`,
	"g",
);
const responsiveText = new RegExp(
	`${BEFORE}(?:sm|md|lg|xl|2xl):text-(?:xs|sm|base|lg|\\d?xl)(?![\\w-])`,
	"g",
);

const isToken = (value: string) =>
	/^\(--[\w-]+\)$/.test(value) || /^\[var\(--[\w-]+\)\]$/.test(value);

export const toPx = (length: string): number | undefined => {
	const match = length.match(/^(-?\d*\.?\d+)(px|rem)?$/);
	if (!match) return undefined;
	const amount = Number(match[1]);
	if (match[2] === "rem") return amount * 16;
	return match[2] === "px" || amount === 0 ? amount : undefined;
};

const arbitraryPx = (value: string) =>
	value.startsWith("[") && value.endsWith("]")
		? toPx(value.slice(1, -1))
		: undefined;

const spacingOk = (value: string) => {
	if (value === "auto" || isToken(value)) return true;
	if (value.startsWith("[")) {
		const px = arbitraryPx(value);
		return px !== undefined && SPACING_PX.has(Math.abs(px));
	}
	if (value === "px" || /^\d/.test(value)) return SPACING_STEPS.has(value);
	return true;
};

const radiusOk = (rest: string) => {
	const parts = rest.replace(/^-/, "");
	const side = RADIUS_SIDES.find(
		(name) => parts === name || parts.startsWith(`${name}-`),
	);
	const value = side ? parts.slice(side.length).replace(/^-/, "") : parts;
	if (RADIUS_NAMES.has(value) || isToken(value)) return true;
	const px = arbitraryPx(value);
	return px !== undefined && RADIUS_PX.has(px);
};

const zOk = (value: string) =>
	value === "auto" ||
	/^\(--postkit-z-[\w-]+\)$/.test(value) ||
	/^\[var\(--postkit-z-[\w-]+\)\]$/.test(value) ||
	!/^[\d[]/.test(value);

const unbalanced = (token: string) =>
	token.endsWith(")") &&
	(token.match(/\(/g)?.length ?? 0) < (token.match(/\)/g)?.length ?? 0);

const trimToken = (token: string): string => {
	const trimmed = token.replace(/[!,;]+$/, "");
	return unbalanced(trimmed) ? trimToken(trimmed.slice(0, -1)) : trimmed;
};

export const scanClasses = (text: string): Finding[] => {
	const findings: Finding[] = [];
	const add = (rule: Rule, value: string, index: number) =>
		findings.push({ rule, value: trimToken(value), index });
	for (const match of text.matchAll(spacingPattern))
		if (!spacingOk(trimToken(match[2]))) add("spacing", match[0], match.index);
	for (const match of text.matchAll(radiusPattern))
		if (!radiusOk(trimToken(match[1]))) add("radius", match[0], match.index);
	for (const match of text.matchAll(zPattern))
		if (!zOk(trimToken(match[1]))) add("z-index", match[0], match.index);
	for (const pattern of [paletteColor, arbitraryColor, hexLiteral])
		for (const match of text.matchAll(pattern))
			add("color", match[0], match.index);
	for (const pattern of [arbitraryText, responsiveText])
		for (const match of text.matchAll(pattern))
			add("type", match[0], match.index);
	return findings;
};
