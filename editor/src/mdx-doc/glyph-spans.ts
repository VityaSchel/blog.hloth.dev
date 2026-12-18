export type Glyph = { from: number; to: number; glyph: string };

export const GLYPHS = new Set(["‘", "’", "“", "”", "…", "—", "–"]);

const SOURCE_FORMS: Record<string, string[]> = {
	"…": ["...", ". . ."],
	"—": ["---", "--"],
	"–": ["--"],
	"“": ["``"],
	"”": ["''"],
};

export const widthAt = (source: string, index: number, glyph: string) =>
	SOURCE_FORMS[glyph]?.find((form) => source.startsWith(form, index))?.length ??
	1;

export const glyphSpans = (source: string, target: string): Glyph[] => {
	const spans: Glyph[] = [];
	let index = 0;
	let offset = 0;
	while (index < source.length && offset < target.length) {
		if (source[index] === target[offset]) {
			index += 1;
			offset += 1;
			continue;
		}
		const glyph = target[offset];
		const width = widthAt(source, index, glyph);
		spans.push({ from: index, to: index + width, glyph });
		index += width;
		offset += 1;
	}
	return index === source.length && offset === target.length ? spans : [];
};
