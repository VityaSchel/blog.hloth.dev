export type GutterOption = "A" | "B" | "C";

export const GUTTER_OPTION: GutterOption = "B";

export type Span = { from: number; to: number };

export type GutterInput = {
	frameWidth: number;
	siteMargin: number;
	option?: GutterOption;
};

export type GutterLayout = {
	option: GutterOption;
	shift: number;
	textX: number;
	columnWidth: number;
	rightMargin: number;
	handle: Span;
	grip: Span;
	plus: Span | null;
	hitBoxes: Span[];
	marquee: { gutter: Span; margin: Span; refusedOnFirstLine: Span[] };
};

export const GRIP_SIZE = 24;
export const HIT_SIZE = 32;
export const GRIP_GAP = 6;
export const GRIP_EDGE_MIN = 8;
export const BUTTON_GAP = 2;
export const SITE_COLUMN = 680;
export const SITE_WIDE_FROM = 768;

export const siteMarginAt = (frameWidth: number) =>
	Math.max(
		frameWidth < SITE_WIDE_FROM ? 24 : 48,
		(frameWidth - SITE_COLUMN) / 2,
	);

const TEXT_X: Record<GutterOption, number> = { A: 64, B: 40, C: 0 };

const span = (from: number, size: number): Span => ({ from, to: from + size });

const hitBox = (button: Span): Span => {
	const reach = (HIT_SIZE - GRIP_SIZE) / 2;
	return { from: button.from - reach, to: button.to + reach };
};

export const center = ({ from, to }: Span) => (from + to) / 2;

const columnOf = (
	option: GutterOption,
	frameWidth: number,
	siteMargin: number,
	textX: number,
) => {
	const siteColumn = frameWidth - 2 * siteMargin;
	return option === "A" ? frameWidth - siteMargin - textX : siteColumn;
};

const buttonsOf = (option: GutterOption, textX: number) => {
	const pair = 2 * GRIP_SIZE + BUTTON_GAP;
	if (option === "B")
		return { plus: null, grip: span(textX - GRIP_GAP - GRIP_SIZE, GRIP_SIZE) };
	const start = option === "C" ? textX : textX - GRIP_GAP - pair;
	return {
		plus: span(start, GRIP_SIZE),
		grip: span(start + GRIP_SIZE + BUTTON_GAP, GRIP_SIZE),
	};
};

export const gutterLayout = ({
	frameWidth,
	siteMargin,
	option = GUTTER_OPTION,
}: GutterInput): GutterLayout => {
	const shift = Math.ceil(Math.max(0, TEXT_X[option] - siteMargin));
	const textX = siteMargin + shift;
	const columnWidth = columnOf(option, frameWidth, siteMargin, textX);
	const textEnd = textX + columnWidth;
	const { plus, grip } = buttonsOf(option, textX);
	const handle = { from: plus?.from ?? grip.from, to: grip.to };
	const hitBoxes = [plus, grip]
		.filter((button): button is Span => button !== null)
		.map(hitBox);
	return {
		option,
		shift,
		textX,
		columnWidth,
		rightMargin: frameWidth - textEnd,
		handle,
		grip,
		plus,
		hitBoxes,
		marquee: {
			gutter: { from: 0, to: textX },
			margin: { from: textEnd, to: frameWidth },
			refusedOnFirstLine: hitBoxes,
		},
	};
};
