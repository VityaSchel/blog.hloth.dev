export type AlbumKind = "carousel" | "gallery";

const lines = (...rows: string[]) => rows.join("\n");

export const TEXTS = {
	after: "Paragraph after the album.",
	closing: "Closing paragraph.",
	last: "Last paragraph.",
} as const;

const NAMES = {
	carousel: {
		tag: "Carousel",
		other: "Gallery",
		one: "carouselOne",
		two: "carouselTwo",
		three: "carouselOne",
	},
	gallery: {
		tag: "Gallery",
		other: "Carousel",
		one: "galleryOne",
		two: "galleryTwo",
		three: "galleryThree",
	},
} as const;

export const itemAlts = (kind: AlbumKind) =>
	kind === "carousel"
		? ["First slide", "Second slide", "Third slide"]
		: ["First picture", "Second picture", "Third picture"];

const primary = (kind: AlbumKind) => {
	const { tag, one, two, three } = NAMES[kind];
	const [first, second, third] = itemAlts(kind);
	return lines(
		`<${tag}>`,
		`\t<Image alt="${first}" src={${one}} />`,
		`\t<Image alt="${second}" src={${two}} />`,
		"\t<Image",
		`\t\talt="${third}"`,
		`\t\tsrc={${three}}`,
		"\t\tblur",
		"\t>",
		"\t\tA third *caption*",
		"\t</Image>",
		`</${tag}>`,
	);
};

const rest = (kind: AlbumKind) => {
	const { other, one, two } = NAMES[kind];
	const file = (name: string) =>
		`"./${name.replace(/([A-Z])/g, "-$1").toLowerCase()}.avif"`;
	return lines(
		TEXTS.after,
		"",
		`import looseOne from ${file(one)};`,
		`import looseTwo from ${file(two)};`,
		"",
		'<Image alt="Loose one" src={looseOne} />',
		"",
		"<Image",
		'\talt="Loose two"',
		"\tsrc={looseTwo}",
		"/>",
		"",
		`import cellOne from ${file(two)};`,
		`import cellTwo from ${file(one)};`,
		"",
		`<${other} caption="Two cells">`,
		'\t<Image alt="Cell one" src={cellOne} />',
		'\t<Image alt="Cell two" src={cellTwo} />',
		`</${other}>`,
		"",
		TEXTS.closing,
		"",
		TEXTS.last,
		"",
	);
};

const ALBUM =
	/<(Carousel|Gallery)[^>]*>\n[\s\S]*?\n<\/\1>\n\nParagraph after the (carousel|gallery)\.\n$/;

export const variantSource = (base: string, kind: AlbumKind) => {
	if (!ALBUM.test(base))
		throw new Error(`album-items: unexpected ${kind} fixture`);
	return base.replace(ALBUM, `${primary(kind)}\n\n${rest(kind)}`);
};
