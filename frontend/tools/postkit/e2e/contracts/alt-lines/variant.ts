const ANCHOR = '<Image src={imga47d9fb73} alt="" />\n';

export const PLAIN_ALT = "A plain picture";
export const INLINE_ALT = "Rough translation:\n“First line”\n\nLast line";
export const LAYOUT_ALT = "Translation:\n— First reply\n\n— Second reply";

const INLINE =
	'<Image src={imga47d9fb73} alt={"Rough translation:\\n“First line”\\n\\nLast line"} background forceAlt />';

const LAYOUT = [
	"<Image",
	"\tsrc={imga47d9fb73}",
	"\talt={",
	'\t\t"Translation:\\n— First reply\\n\\n— Second reply"',
	"\t}",
	"\tbackground",
	"\tforceAlt",
	"/>",
].join("\n");

const PLAIN = `<Image src={imga47d9fb73} alt="${PLAIN_ALT}" background />`;

const section = (plain: string, inline: string, layout: string) =>
	["", "### Alt captions", "", plain, "", inline, "", layout, ""].join("\n");

const into = (real: string, text: string) => {
	if (!real.includes(ANCHOR)) throw new Error("the real post lost its anchor");
	return real.replace(ANCHOR, `${ANCHOR}${text}`);
};

export const variantOf = (real: string) =>
	into(real, section(PLAIN, INLINE, LAYOUT));

export const EXPECTED: Record<string, (real: string) => string> = {
	caption: (real) =>
		into(real, section(PLAIN.replace(" />", " forceAlt />"), INLINE, LAYOUT)),
	typed: (real) =>
		into(
			real,
			section(
				'<Image src={imga47d9fb73} alt={"First line\\nSecond line"} background forceAlt />',
				INLINE,
				LAYOUT,
			),
		),
	inline: (real) =>
		into(
			real,
			section(
				PLAIN,
				INLINE.replace('Last line"', 'Last line\\nAdded line"'),
				LAYOUT,
			),
		),
	layout: (real) =>
		into(
			real,
			section(
				PLAIN,
				INLINE,
				LAYOUT.replace('Second reply"', 'Second reply\\nAdded line"'),
			),
		),
	plain: (real) =>
		into(
			real,
			section(
				'<Image src={imga47d9fb73} alt={"A plain picture\\nsecond line\\npasted line"} background />',
				INLINE,
				LAYOUT,
			),
		),
};
