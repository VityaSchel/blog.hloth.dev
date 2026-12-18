export type ByteRange = { from: number; to: number };

const BLOCK_GAP = "\n\n";

export const blockRange = (source: string, anchor: string): ByteRange => {
	const at = source.indexOf(anchor);
	if (at < 0) throw new Error(`expectSplice: no block holds "${anchor}"`);
	if (source.indexOf(anchor, at + 1) >= 0)
		throw new Error(`expectSplice: "${anchor}" is in more than one place`);
	const before = source.lastIndexOf(BLOCK_GAP, at);
	const after = source.indexOf(BLOCK_GAP, at + anchor.length);
	return {
		from: before < 0 ? 0 : before,
		to: after < 0 ? source.length : after + BLOCK_GAP.length,
	};
};

export const anchorsRange = (source: string, anchors: string[]): ByteRange => {
	const ranges = anchors.map((anchor) => blockRange(source, anchor));
	return {
		from: Math.min(...ranges.map((range) => range.from)),
		to: Math.max(...ranges.map((range) => range.to)),
	};
};

export const changedRange = (before: string, after: string): ByteRange => {
	const limit = Math.min(before.length, after.length);
	let prefix = 0;
	while (prefix < limit && before[prefix] === after[prefix]) prefix += 1;
	let suffix = 0;
	while (
		suffix < limit - prefix &&
		before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
	)
		suffix += 1;
	return { from: prefix, to: before.length - suffix };
};

const lineOf = (source: string, offset: number) =>
	source.slice(0, offset).split("\n").length;

const excerpt = (source: string, offset: number) =>
	JSON.stringify(source.slice(Math.max(0, offset - 30), offset + 30));

export const spliceProblem = (
	before: string,
	after: string,
	range: ByteRange,
) => {
	if (before === after) return null;
	const changed = changedRange(before, after);
	if (changed.from >= range.from && changed.to <= range.to) return null;
	const stray = changed.from < range.from ? changed.from : changed.to;
	return `the change spans bytes ${changed.from} to ${changed.to} of the fixture, outside the edited block's ${range.from} to ${range.to}: it starts at line ${lineOf(before, stray)} near ${excerpt(before, stray)}`;
};

export const expectSplice = (
	before: string,
	after: string,
	range: ByteRange,
	label = "bytes",
) => {
	const problem = spliceProblem(before, after, range);
	if (problem) throw new Error(`expectSplice (${label}): ${problem}`);
};
