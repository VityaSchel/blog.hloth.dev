import type { Shape } from "./parity";
import { isLabel } from "./parity-matrix";

type Origin = [number, number];

export const caseOrigins = (nodes: (Shape | string)[]): Origin[] =>
	nodes
		.filter((node): node is Shape => isLabel(node))
		.map((label) => label.at ?? [0, 0]);

const visible = (shape: Shape) => shape.box[0] > 0 && shape.box[1] > 0;

const walk = (
	path: string,
	editor: Shape | string | undefined,
	page: Shape | string | undefined,
	origins: [Origin, Origin],
	tolerance: number,
	out: string[],
) => {
	if (typeof editor !== "object" || typeof page !== "object") return;
	if (editor.tag !== page.tag) return;
	const here = `${path} > ${editor.tag}`;
	for (const axis of [0, 1]) {
		const ours = editor.scroll?.[axis] ?? 0;
		const theirs = page.scroll?.[axis] ?? 0;
		if (Math.abs(ours - theirs) > tolerance)
			out.push(`${here} scroll${axis ? "Top" : "Left"}: ${ours} ≠ ${theirs}`);
	}
	if (visible(editor) && visible(page) && editor.at && page.at)
		for (const axis of [0, 1]) {
			const ours = editor.at[axis] - origins[0][axis];
			const theirs = page.at[axis] - origins[1][axis];
			if (Math.abs(ours - theirs) > tolerance)
				out.push(`${here} ${axis ? "top" : "left"}: ${ours} ≠ ${theirs}`);
		}
	const length = Math.min(editor.children.length, page.children.length);
	for (let index = 0; index < length; index += 1)
		walk(
			`${here}[${index}]`,
			editor.children[index],
			page.children[index],
			origins,
			tolerance,
			out,
		);
};

export const positionMismatches = (
	editor: (Shape | string)[],
	page: (Shape | string)[],
	origins: [Origin, Origin],
	tolerance = 1,
) => {
	const out: string[] = [];
	const length = Math.min(editor.length, page.length);
	for (let index = 0; index < length; index += 1)
		walk(`#${index}`, editor[index], page[index], origins, tolerance, out);
	return out;
};

export const blockLayoutMismatches = (
	editor: (Shape | string)[],
	page: (Shape | string)[],
	tolerance = 1,
) =>
	editor.flatMap((block, index) => {
		const other = page[index];
		if (typeof block !== "object" || typeof other !== "object") return [];
		if (!block.at || !other.at) return [];
		return positionMismatches(
			[block],
			[other],
			[block.at, other.at],
			tolerance,
		).map((line) => line.replace(/^#0/, `#${index}`));
	});

export const pitchMismatches = (
	editor: Origin[],
	page: Origin[],
	tolerance = 1,
) =>
	editor.slice(1).flatMap((origin, index) => {
		const ours = origin[1] - editor[index][1];
		const theirs = (page[index + 1]?.[1] ?? NaN) - (page[index]?.[1] ?? NaN);
		return Math.abs(ours - theirs) <= tolerance
			? []
			: [`case ${index + 1} → ${index + 2} pitch: ${ours} ≠ ${theirs}`];
	});
