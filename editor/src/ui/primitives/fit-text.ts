import {
	graphemeLength,
	middleTruncate,
} from "blog.hloth.dev-shared/src/truncate";

export type Measure = (text: string) => number;

export const fitMiddle = (text: string, width: number, measure: Measure) => {
	if (measure(text) <= width) return text;
	let low = 1;
	let high = graphemeLength(text) - 1;
	while (low < high) {
		const middle = Math.ceil((low + high) / 2);
		if (measure(middleTruncate(text, middle)) <= width) low = middle;
		else high = middle - 1;
	}
	return middleTruncate(text, low);
};

export const canvasMeasure = (element: HTMLElement): Measure | undefined => {
	let context: CanvasRenderingContext2D | null = null;
	try {
		context = document.createElement("canvas").getContext("2d");
	} catch {
		return undefined;
	}
	if (!context || typeof context.measureText !== "function") return undefined;
	const style = getComputedStyle(element);
	context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
	const measured = context;
	return (text) => measured.measureText(text).width;
};
