import { albumSpecs, captionProp } from "./album-specs";

type BasePropSpec = { name: string; label: string };

type BooleanFallback = boolean | { not: string };

type Range = { min: number; max: number; step: number; fallback: number };

type TextFlags = { required?: boolean; allowEmpty?: boolean; excludes?: string };

type AssetFlags = { variant?: number; companion?: string; poster?: string };

export type PropSpec = BasePropSpec &
	(
		| ({ kind: "string" } & TextFlags)
		| ({ kind: "number" } & Range)
		| { kind: "boolean"; requires?: string; fallback?: BooleanFallback }
		| { kind: "emoji"; excludes?: string }
		| ({ kind: "asset"; accept: "image" | "video" } & AssetFlags)
		| { kind: "original" }
	);

export type ComponentSpec = {
	name: string;
	label: string;
	container: boolean;
	inline: boolean;
	content: string | null;
	rootTag: string;
	slotTag: string | null;
	props: PropSpec[];
};

export const componentSpecs = [
	{
		name: "Image",
		label: "Image",
		container: true,
		inline: false,
		content: "paragraph?",
		rootTag: "figure",
		slotTag: "figcaption",
		props: [
			{ kind: "asset", name: "src", label: "Source", accept: "image" },
			{
				kind: "string",
				name: "alt",
				label: "Alt text",
				required: true,
				allowEmpty: true,
			},
			{ kind: "boolean", name: "background", label: "Padded background" },
			{
				kind: "boolean",
				name: "forceAlt",
				label: "Show alt as caption",
				requires: "background",
			},
			{ kind: "boolean", name: "blur", label: "Blur until clicked" },
			{ kind: "original", name: "original", label: "Open original on click" },
		],
	},
	{
		name: "Video",
		label: "Video",
		container: true,
		inline: false,
		content: "paragraph?",
		rootTag: "figure",
		slotTag: "figcaption",
		props: [
			{
				kind: "asset",
				name: "src",
				label: "Source",
				accept: "video",
				companion: "srcHvc1",
				poster: "poster",
			},
			{
				kind: "asset",
				name: "srcHvc1",
				label: "Safari HEVC",
				accept: "video",
				variant: 1,
			},
			{ kind: "asset", name: "poster", label: "Poster", accept: "image" },
			{ kind: "string", name: "alt", label: "Alt text" },
			{ kind: "boolean", name: "autoplay", label: "Autoplay" },
			{
				kind: "boolean",
				name: "controls",
				label: "Controls",
				fallback: { not: "autoplay" },
			},
		],
	},
	{
		name: "Callout",
		label: "Callout",
		container: true,
		inline: false,
		content: "block*",
		rootTag: "div",
		slotTag: "div",
		props: [
			{ kind: "emoji", name: "icon", label: "Emoji", excludes: "emoji" },
			{
				kind: "string",
				name: "emoji",
				label: "Unicode emoji",
				excludes: "icon",
			},
		],
	},
	{
		name: "Embed",
		label: "Embed",
		container: true,
		inline: false,
		content: "paragraph?",
		rootTag: "figure",
		slotTag: "figcaption",
		props: [
			{ kind: "string", name: "url", label: "URL", required: true },
			{ kind: "string", name: "service", label: "Service" },
			{
				kind: "number",
				name: "ar",
				label: "Aspect ratio",
				min: 0.25,
				max: 4,
				step: 0.01,
				fallback: 16 / 9,
			},
		],
	},
	{
		name: "RichLink",
		label: "Rich link",
		container: false,
		inline: false,
		content: null,
		rootTag: "div",
		slotTag: null,
		props: [{ kind: "string", name: "url", label: "URL", required: true }],
	},
	{
		name: "Emoji",
		label: "Emoji",
		container: false,
		inline: true,
		content: null,
		rootTag: "span",
		slotTag: null,
		props: [{ kind: "emoji", name: "icon", label: "Emoji" }],
	},
	{
		name: "Carousel",
		label: "Carousel",
		container: true,
		inline: false,
		content: "(image | video)+",
		rootTag: "div",
		slotTag: null,
		props: [captionProp],
	},
	{
		name: "Panorama",
		label: "Panorama",
		container: true,
		inline: false,
		content: "image",
		rootTag: "div",
		slotTag: null,
		props: [],
	},
	{
		name: "Attachments",
		label: "Attachments",
		container: true,
		inline: false,
		content: "block*",
		rootTag: "div",
		slotTag: "ol",
		props: [],
	},
	...albumSpecs,
] satisfies ComponentSpec[];

export const componentSpec = (name: string): ComponentSpec | undefined =>
	componentSpecs.find((spec) => spec.name === name);
