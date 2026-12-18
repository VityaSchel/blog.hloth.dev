import { scanClasses, type Finding } from "./token-classes";
import { scanCss } from "./token-css";

export type Located = Finding & { line: number };

const STYLE_BLOCK = /<style[^>]*>([\s\S]*?)<\/style>/g;

const blankOut = (text: string, start: number, end: number) =>
	text.slice(0, start) +
	text.slice(start, end).replace(/[^\n]/g, " ") +
	text.slice(end);

const lineAt = (text: string, index: number) =>
	text.slice(0, index).split("\n").length;

const markupFindings = (text: string): Finding[] => {
	let markup = text;
	const styles: Finding[] = [];
	for (const match of text.matchAll(STYLE_BLOCK)) {
		const start = match.index + match[0].indexOf(match[1]);
		styles.push(
			...scanCss(match[1]).map((finding) => ({
				...finding,
				index: start + finding.index,
			})),
		);
		markup = blankOut(markup, start, start + match[1].length);
	}
	return [...scanClasses(markup), ...styles];
};

export const scanSource = (file: string, text: string): Located[] =>
	(file.endsWith(".css") ? scanCss(text) : markupFindings(text))
		.map((finding) => ({ ...finding, line: lineAt(text, finding.index) }))
		.sort((left, right) => left.index - right.index);

export const tally = (findings: Finding[]) => {
	const counts: Record<string, number> = {};
	for (const { rule, value } of findings) {
		const key = `${rule} ${value}`;
		counts[key] = (counts[key] ?? 0) + 1;
	}
	return counts;
};
