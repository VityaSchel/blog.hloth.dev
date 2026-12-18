import type { Locator, Page } from "@playwright/test";

export type Placeholder = {
	name: string;
	kind: string;
	title: string;
	action: string;
	settings: string;
	field: string;
	source: string;
	locate: (page: Page) => Locator;
};

const content = ".postkit-content";
const blank = (component: string) => (page: Page) =>
	page
		.locator(
			`${content} .postkit-component.is-blank[data-component="${component}"]`,
		)
		.last();
const blankInside = (outer: string) => (page: Page) =>
	page
		.locator(
			`${content} [data-component="${outer}"] .postkit-component.is-blank`,
		)
		.last();

export const PLACEHOLDERS: Placeholder[] = [
	{
		name: "embed",
		kind: "embed",
		title: "Embed",
		action: "Embed",
		settings: "Embed settings",
		field: "url",
		source: '<Embed url="" />',
		locate: blank("Embed"),
	},
	{
		name: "rich-link",
		kind: "richlink",
		title: "Rich link",
		action: "Add link",
		settings: "Rich link settings",
		field: "url",
		source: '<RichLink url="" />',
		locate: blank("RichLink"),
	},
	{
		name: "video",
		kind: "video",
		title: "Video",
		action: "Choose video…",
		settings: "Video settings",
		field: "src",
		source: '<Video alt="Placeholder video" />',
		locate: blank("Video"),
	},
	{
		name: "image",
		kind: "image",
		title: "Image",
		action: "Choose images…",
		settings: "Image settings",
		field: "src",
		source: '<Image alt="Placeholder image" />',
		locate: (page) =>
			page
				.locator(
					`${content} .is-blank[data-component="Image"]:not(:is([data-component="Panorama"], [data-component="Carousel"]) *)`,
				)
				.last(),
	},
	{
		name: "panorama",
		kind: "panorama",
		title: "Panorama",
		action: "Choose image…",
		settings: "Image settings",
		field: "src",
		source: '<Panorama>\n\t<Image alt="Placeholder panorama" />\n</Panorama>',
		locate: blankInside("Panorama"),
	},
	{
		name: "carousel",
		kind: "carousel",
		title: "Carousel",
		action: "Choose files…",
		settings: "Image settings",
		field: "src",
		source: '<Carousel>\n\t<Image alt="Placeholder carousel" />\n</Carousel>',
		locate: blankInside("Carousel"),
	},
	{
		name: "attachments",
		kind: "attachments",
		title: "Attachments",
		action: "Add link",
		settings: "Attachments settings",
		field: "content",
		source: "<Attachments>\n</Attachments>",
		locate: blank("Attachments"),
	},
];

export const PLACEHOLDER_FIXTURE = `\n${PLACEHOLDERS.map((placeholder) => placeholder.source).join("\n\n")}\n`;
