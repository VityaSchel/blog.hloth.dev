const TAIL = /(?<=^|\n)((?:import\s[^\n]*\n)+)\n$/;
const NAME = /^import\s+(\w+)\s+from\s/;

export const placeImports = (
	preamble: string,
	added: string[],
	order: string[],
) => {
	const tail = TAIL.exec(preamble);
	if (!tail) return null;
	const rank = (line: string) => order.indexOf(NAME.exec(line)?.[1] ?? "");
	const lines = tail[1].slice(0, -1).split("\n");
	for (const line of added) {
		const at = lines.findIndex((other) => rank(other) > rank(line));
		lines.splice(at < 0 ? lines.length : at, 0, line);
	}
	return { preamble: preamble.slice(0, tail.index), imports: lines };
};
