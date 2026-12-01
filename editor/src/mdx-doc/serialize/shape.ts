import type { Nodes } from "mdast";
import { fromMdastAttributes } from "../attributes";
import { canonicalJson } from "../hash";

type Ranges = [number, number][];

type Shape = { chars: string[]; units: string[]; spans: Map<string, Ranges> };

const TEXT_PARENTS = new Set(["paragraph", "heading", "tableCell"]);

const keyOf = (node: Nodes): string | null => {
	switch (node.type) {
		case "emphasis":
		case "strong":
		case "delete":
		case "inlineCode":
			return node.type;
		case "link":
			return canonicalJson([node.type, node.url, node.title ?? null]);
		case "linkReference":
			return canonicalJson([
				node.type,
				node.identifier,
				node.label ?? null,
				node.referenceType,
			]);
		case "mdxJsxTextElement":
			return node.children.length
				? canonicalJson([
						node.type,
						node.name,
						fromMdastAttributes(node.attributes),
					])
				: null;
		default:
			return null;
	}
};

const shapeOf = (root: Nodes): Shape => {
	const shape: Shape = { chars: [], units: [], spans: new Map() };
	const push = (char: string, stack: string[]) => {
		shape.chars.push(char);
		shape.units.push(`${char}\u0000${stack.join("\u0001")}`);
	};
	const walk = (node: Nodes, stack: string[]) => {
		const key = keyOf(node);
		const inner = key ? [...stack, key] : stack;
		const start = shape.chars.length;
		if (node.type === "text" || node.type === "inlineCode")
			for (const char of node.value) push(char, inner);
		else if ("children" in node)
			for (const child of node.children) walk(child, inner);
		else push(`￼${node.type}`, inner);
		if (key)
			shape.spans.set(key, [
				...(shape.spans.get(key) ?? []),
				[start, shape.chars.length],
			]);
		if (TEXT_PARENTS.has(node.type)) push(" ", []);
	};
	walk(root, []);
	return shape;
};

const tally = (ranges: Ranges = []) => {
	let runs = 0;
	let end = -1;
	for (const [from, to] of [...ranges].sort((a, b) => a[0] - b[0])) {
		if (from === to) continue;
		if (from > end) runs += 1;
		end = Math.max(end, to);
	}
	const empty = ranges.filter(([from, to]) => from === to).length;
	return { splits: ranges.length - empty - runs, runs, empty };
};

const unchanged = (a: string[], b: string[]) => {
	const limit = Math.min(a.length, b.length);
	let prefix = 0;
	while (prefix < limit && a[prefix] === b[prefix]) prefix += 1;
	let suffix = 0;
	while (
		suffix < limit - prefix &&
		a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
	)
		suffix += 1;
	return prefix + suffix;
};

export type Fit = "kept" | "emptied" | "changed";

export const shapeFit = (before: Nodes, after: Nodes): Fit => {
	const a = shapeOf(before);
	const b = shapeOf(after);
	if (unchanged(a.units, b.units) < unchanged(a.chars, b.chars))
		return "changed";
	let fit: Fit = "kept";
	for (const key of new Set([...a.spans.keys(), ...b.spans.keys()])) {
		const old = tally(a.spans.get(key));
		const now = tally(b.spans.get(key));
		const merged = Math.max(0, old.runs - now.runs);
		if (now.splits > old.splits + merged) return "changed";
		if (now.empty > old.empty) fit = "emptied";
	}
	return fit;
};
