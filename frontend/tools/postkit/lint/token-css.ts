import {
	RADIUS_PX,
	SPACING_PX,
	scanClasses,
	toPx,
	type Finding,
} from "./token-classes";

const SPACING_PROPERTY =
	/^(?:padding|margin|scroll-padding|scroll-margin)(?:-[a-z-]+)?$|^(?:row-|column-)?gap$/;
const RADIUS_PROPERTY = /^border(?:-[a-z]+)*-radius$/;
const COLOR_FUNCTION =
	/(?<![\w-])(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\([^)]*\)|#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})(?![\w-])/i;
const NAMED_COLOR =
	/(?<![\w-])(?:black|white|red|green|blue|gray|grey|yellow|orange|purple|pink|silver)(?![\w-])/i;
const COLOR_PROPERTY =
	/^(?:color|background(?:-color)?|border(?:-[a-z]+)*(?:-color)?|outline(?:-color)?|fill|stroke|box-shadow|text-shadow|text-decoration(?:-color)?|caret-color|accent-color|column-rule(?:-color)?)$/;
const MASK = /^(?:-webkit-)?mask(?:-[a-z-]+)?$/;
const LENGTH = /(?<![\w.#-])-?\d*\.?\d+(?:px|rem)(?![\w-])/g;
const DECLARATION = /(?<![\w-])(--[\w-]+|[a-z-]+)\s*:\s*([^;{}]+)/g;
const APPLY = /@apply\s+([^;]+);/g;

const blank = (text: string) => text.replace(/[^\n]/g, " ");

export const stripComments = (css: string) =>
	css.replace(/\/\*[\s\S]*?\*\//g, blank);

const lengthsOff = (value: string, allowed: (px: number) => boolean) =>
	[...value.matchAll(LENGTH)].filter((match) => {
		const px = toPx(match[0]);
		return px !== undefined && !allowed(px);
	});

const zOk = (value: string) =>
	/^(?:auto|inherit|initial|unset)$/.test(value) ||
	/var\(--postkit-z-[\w-]+\)/.test(value);

const depthAt = (before: string) =>
	(before.match(/\{/g)?.length ?? 0) - (before.match(/\}/g)?.length ?? 0);

const isDeclaration = (css: string, index: number) => {
	const before = css.slice(0, index);
	const statement = Math.max(
		...[";", "{", "}", "\n"].map((mark) => before.lastIndexOf(mark)),
	);
	return (
		depthAt(before) > 0 &&
		css.slice(statement + 1, index).trim() === "" &&
		!/^[^:]*:[^;{}]*\{/.test(css.slice(index))
	);
};

export const scanCss = (source: string): Finding[] => {
	const css = stripComments(source);
	const findings: Finding[] = [];
	for (const match of css.matchAll(DECLARATION)) {
		if (!isDeclaration(css, match.index)) continue;
		const [whole, property, raw] = match;
		const value = raw.trim();
		const at = match.index + whole.indexOf(raw);
		const add = (rule: Finding["rule"], found: string, offset = 0) =>
			findings.push({
				rule,
				value: `${property}: ${found}`,
				index: at + offset,
			});
		if (SPACING_PROPERTY.test(property))
			for (const length of lengthsOff(value, (px) =>
				SPACING_PX.has(Math.abs(px)),
			))
				add("spacing", length[0], length.index);
		if (RADIUS_PROPERTY.test(property))
			for (const length of lengthsOff(
				value,
				(px) => RADIUS_PX.has(px) || px >= 999,
			))
				add("radius", length[0], length.index);
		if (property === "z-index" && !zOk(value)) add("z-index", value);
		const color = MASK.test(property) ? null : value.match(COLOR_FUNCTION);
		if (color) add("color", color[0], color.index);
		else if (COLOR_PROPERTY.test(property)) {
			const named = value.match(NAMED_COLOR);
			if (named) add("color", named[0], named.index);
		}
	}
	for (const match of css.matchAll(APPLY))
		for (const finding of scanClasses(match[1]))
			findings.push({
				...finding,
				index: match.index + match[0].indexOf(match[1]) + finding.index,
			});
	return findings;
};
