import type { Node as PmNode } from "prosemirror-model";

const BULLET = /^[-*+](?=[ \t]|$)/;
const ORDERED = /^(\d{1,9})([.)])(?=[ \t]|$)/;
const OTHER: Record<string, string> = {
	"-": "*",
	"*": "-",
	"+": "-",
	".": ")",
	")": ".",
};

export type Joined = { node: PmNode; text: string; indent?: string };

const lineAfter = (line: string, indent: string) =>
	line.startsWith(indent) ? line.slice(indent.length) : null;

const markerOf = (text: string) =>
	BULLET.exec(text)?.[0] ?? ORDERED.exec(text)?.[2] ?? null;

const swapMarker = (line: string, from: string) => {
	if (from === "." || from === ")")
		return line.replace(ORDERED, (match, number: string, delimiter: string) =>
			delimiter === from ? `${number}${OTHER[from]}` : match,
		);
	return line.replace(BULLET, (match) =>
		match === from ? OTHER[from] : match,
	);
};

const remarked = (text: string, from: string, indent: string) =>
	text
		.split("\n")
		.map((line, index) => {
			if (!index) return swapMarker(line, from);
			const rest = lineAfter(line, indent);
			return rest === null ? line : indent + swapMarker(rest, from);
		})
		.join("\n");

const sameKind = (a: PmNode, b: PmNode) =>
	a.type.name === "list" &&
	b.type.name === "list" &&
	Boolean(a.attrs.ordered) === Boolean(b.attrs.ordered);

export const separateList = (
	previous: Joined | null,
	current: Joined,
): string => {
	if (!previous || !sameKind(previous.node, current.node)) return current.text;
	const marker = markerOf(current.text);
	if (!marker || marker !== markerOf(previous.text)) return current.text;
	return remarked(current.text, marker, current.indent ?? "");
};
