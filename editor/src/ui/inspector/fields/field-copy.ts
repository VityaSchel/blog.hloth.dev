import {
	componentSpecs,
	type PropSpec,
} from "blog.hloth.dev-shared/src/component-specs";

export type FieldCopy = {
	label: string;
	description?: string;
	placeholder?: string;
	emptyWarning?: string;
	missing?: string;
};

type Copy = Omit<FieldCopy, "label"> & { label?: string };

const formatNumber = (value: number) => String(Number(value.toFixed(2)));

const rangeText = (prop: PropSpec) =>
	prop.kind === "number"
		? `${formatNumber(prop.min)} to ${formatNumber(prop.max)}`
		: "";

const captionCopy = (block: string): Copy => ({
	description: `Shown under the ${block}.`,
	placeholder: "Optional caption",
});

const SHARED: Record<string, Copy> = {
	"Image.src": { description: "Any photo, re-encoded as AVIF." },
	"Image.alt": {
		description:
			"Describe what the image shows. Leave empty only for decorative images.",
		placeholder: "Describe what the image shows",
		emptyWarning: "Empty alt hides this image from screen readers.",
	},
	"Image.background": {
		description: "Adds the site's padded backdrop behind the image.",
	},
	"Image.forceAlt": {
		description:
			"Prints the alt text under the image. Turns on Padded background.",
	},
	"Image.blur": {
		description: "Blurred on the page until a reader clicks it.",
	},
	"Image.original": {
		description:
			"Clicking the image opens the untouched upload, without location or camera details.",
	},
	"Video.src": { description: "MP4, WebM or MOV, played as is." },
	"Video.srcHvc1": {
		description: "Optional HEVC copy that Safari plays instead.",
	},
	"Video.poster": {
		description:
			"Shown until the video plays. Uploads make it from the first frame.",
	},
	"Video.alt": {
		description: "Describe what the video shows.",
		placeholder: "Describe what the video shows",
	},
	"Video.autoplay": { description: "Plays muted and loops." },
	"Video.controls": { description: "Shown by default unless Autoplay is on." },
	"Callout.icon": {
		description: "A custom emoji from the site. Replaces the Unicode emoji.",
		placeholder: "Choose an icon",
	},
	"Callout.emoji": {
		description: "Any emoji character, e.g. 💡",
		placeholder: "e.g. 💡",
	},
	"Embed.url": {
		placeholder: "https://youtube.com/watch?v=…",
		missing: "Add a URL to render this embed",
	},
	"Embed.service": {
		description: "Shown on the load button. Detected from the URL when empty.",
		placeholder: "Detected from the URL",
	},
	"RichLink.url": {
		placeholder: "https://example.com/article",
		missing: "Add a URL to render this link",
	},
	"Emoji.icon": { placeholder: "Choose an emoji" },
	"InlineImage.src": {
		description: "Shown at text height, like an emoji. Re-encoded as AVIF.",
	},
	"InlineImage.alt": {
		description:
			"Read out in place of the picture. Leave empty when it only decorates the line.",
		placeholder: "Describe the picture",
		emptyWarning: "Empty alt hides this picture from screen readers.",
	},
	"Carousel.caption": captionCopy("carousel"),
	"Gallery.caption": captionCopy("gallery"),
	"Sketch.src": { description: "A drawing beside the text." },
	"Sketch.alt": {
		description: "Describe what the sketch shows.",
		placeholder: "Describe what the sketch shows",
	},
	"Sketch.side": {
		description: "Left or right of the text. Right when empty.",
		placeholder: "right",
	},
	"Sketch.rotate": {
		description: "Tilt in degrees, -45 to 45.",
		placeholder: "4",
	},
};

const derived = (prop: PropSpec): Copy =>
	prop.kind === "number"
		? {
				description: `Width ÷ height, ${rangeText(prop)}. A ratio like 16/9 works.`,
				placeholder: formatNumber(prop.fallback),
			}
		: {};

export const fieldCopy = (component: string, prop: PropSpec): FieldCopy => ({
	label: prop.label,
	...derived(prop),
	...SHARED[`${component}.${prop.name}`],
});

export const missingValue = (component: string, prop: PropSpec) =>
	fieldCopy(component, prop).missing ?? `Add a value for ${prop.label}`;

export const rangeError = (prop: PropSpec) =>
	`Use a value from ${rangeText(prop)}`;

export const allFieldCopy = () =>
	componentSpecs.flatMap((spec) =>
		spec.props.map((prop) => ({
			component: spec.name,
			prop: prop as PropSpec,
			copy: fieldCopy(spec.name, prop as PropSpec),
		})),
	);

const RATIO = /^\s*([\d.]+)\s*\/\s*([\d.]+)\s*$/;

export const numericText = (text: string) => {
	const ratio = RATIO.exec(text);
	const value = ratio ? Number(ratio[1]) / Number(ratio[2]) : Number(text);
	return text.trim() && Number.isFinite(value)
		? String(Number(value.toFixed(4)))
		: "";
};
