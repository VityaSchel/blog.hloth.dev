const OPENING = /^<([A-Z]\w*)\b/;

const lacksData = (block: string) =>
	/\burl=(""|'')/.test(block) ||
	Array.from(block.matchAll(/<Image\b[^>]*>/g)).some(
		([tag]) => !/\bsrc=/.test(tag),
	);

const blockEnd = (lines: string[], start: number, name: string) => {
	if (/\/>\s*$/.test(lines[start])) return start;
	if (new RegExp(`</${name}>\\s*$`).test(lines[start])) return start;
	const closing = new RegExp(`^</${name}>`);
	for (let index = start + 1; index < lines.length; index += 1)
		if (closing.test(lines[index])) return index;
	return start;
};

export const renderableSource = (source: string) => {
	const lines = source.split("\n");
	const kept: string[] = [];
	const dropped: string[] = [];
	for (let index = 0; index < lines.length; index += 1) {
		const name = OPENING.exec(lines[index])?.[1];
		if (!name) {
			kept.push(lines[index]);
			continue;
		}
		const end = blockEnd(lines, index, name);
		const block = lines.slice(index, end + 1).join("\n");
		if (lacksData(block)) dropped.push(block);
		else kept.push(block);
		index = end;
	}
	return { source: kept.join("\n"), dropped };
};
