export const ELLIPSIS = "…";

const MAX_EXTENSION = 10;

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

const graphemes = (text: string): string[] =>
	Array.from(segmenter.segment(text), ({ segment }) => segment);

const extensionLength = (characters: string[]): number => {
	const dot = characters.lastIndexOf(".");
	const length = characters.length - dot;
	if (dot <= 0 || length > MAX_EXTENSION || length < 2) return 0;
	return characters.slice(dot).some((character) => /\s/.test(character)) ? 0 : length;
};

export const graphemeLength = (text: string): number => graphemes(text).length;

export const endTruncate = (text: string, max: number): string => {
	const characters = graphemes(text);
	if (characters.length <= max) return text;
	if (max < 2) return ELLIPSIS;
	return (
		characters
			.slice(0, max - 1)
			.join("")
			.trimEnd() + ELLIPSIS
	);
};

export const middleTruncate = (text: string, max: number): string => {
	const characters = graphemes(text);
	if (characters.length <= max) return text;
	if (max < 2) return ELLIPSIS;
	const budget = max - 1;
	const extension = extensionLength(characters);
	const half = Math.floor(budget / 2);
	const tail = extension && extension < budget ? Math.max(extension, half) : half;
	const head = characters
		.slice(0, budget - tail)
		.join("")
		.trimEnd();
	const end = characters
		.slice(characters.length - tail)
		.join("")
		.trimStart();
	return head + ELLIPSIS + end;
};
