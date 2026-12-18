const OPENING = /^\s*<([A-Z][\w.]*)(?:\s[^>]*)?>?\s*$/;
const SELF_CLOSED = /\/>\s*$/;
const CLOSING = /^\s*<\/[A-Z][\w.]*>\s*$/;
const CLOSES_TAG = /^\s*\/?>\s*$/;

export const tabIndentJsx = (text: string): string => {
	let depth = 0;
	return text
		.split("\n")
		.map((line) => {
			if (CLOSING.test(line) || CLOSES_TAG.test(line))
				depth = Math.max(0, depth - 1);
			const spaces = /^ */.exec(line)![0].length;
			const tabs = Math.min(Math.floor(spaces / 2), depth);
			const indented = "\t".repeat(tabs) + line.slice(tabs * 2);
			if (OPENING.test(line) && !SELF_CLOSED.test(line)) depth += 1;
			return indented;
		})
		.join("\n");
};

export const lineIndent = (source: string, offset: number): string =>
	source.slice(source.lastIndexOf("\n", offset - 1) + 1, offset);

export const indentLines = (text: string, indent: string): string =>
	text
		.split("\n")
		.map((line) => (line ? indent + line : line))
		.join("\n");

export const indentFollowing = (text: string, indent: string): string =>
	text.replace(/\n(?=[^\n])/g, `\n${indent}`);
