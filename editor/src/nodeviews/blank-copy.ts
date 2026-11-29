export type BlankKind =
	| "image"
	| "video"
	| "carousel"
	| "gallery"
	| "panorama"
	| "embed"
	| "richlink"
	| "attachments"
	| "settings";

export type BlankRun = "pick" | "url" | "content" | "settings";

export type BlankCopy = {
	kind: BlankKind;
	title: string;
	description: string;
	action: string;
	hint: string;
	run: BlankRun;
	prop?: string;
	accept?: "image" | "video" | "media";
	multiple: boolean;
	input?: "url";
	placeholder?: string;
};

type Fixed = Omit<BlankCopy, "kind">;

const pick = (
	title: string,
	description: string,
	action: string,
	accept: BlankCopy["accept"],
	multiple: boolean,
): Fixed => ({
	title,
	description,
	action,
	hint: "Choose",
	run: "pick",
	prop: "src",
	accept,
	multiple,
});

const link = (
	title: string,
	description: string,
	action: string,
	placeholder: string,
): Fixed => ({
	title,
	description,
	action,
	hint: "Paste a link",
	run: "url",
	prop: "url",
	multiple: false,
	input: "url",
	placeholder,
});

export const BLANK_COPY: Record<Exclude<BlankKind, "settings">, Fixed> = {
	image: pick(
		"Image",
		"Drop images here, or choose files. Two or more become a carousel.",
		"Choose images…",
		"image",
		true,
	),
	video: pick(
		"Video",
		"Drop a video here, or choose a file. It's encoded to WebM and HEVC.",
		"Choose video…",
		"video",
		false,
	),
	carousel: pick(
		"Carousel",
		"Drop images or videos here, or choose several at once.",
		"Choose files…",
		"media",
		true,
	),
	gallery: pick(
		"Gallery",
		"Drop images or videos here, or choose several at once.",
		"Choose files…",
		"media",
		true,
	),
	panorama: pick(
		"Panorama",
		"Drop a wide image here. It spans the full window.",
		"Choose image…",
		"image",
		false,
	),
	embed: link(
		"Embed",
		"Paste a YouTube, Spotify, X or other link.",
		"Embed",
		"https://youtube.com/watch?v=…",
	),
	richlink: link(
		"Rich link",
		"Paste a link to show its preview card.",
		"Add link",
		"https://example.com/article",
	),
	attachments: {
		title: "Attachments",
		description: "Add links to files, repos or downloads.",
		action: "Add link",
		hint: "Add link",
		run: "content",
		multiple: false,
	},
};

export const blankCopyOf = (kind: BlankKind, label = ""): BlankCopy =>
	kind === "settings"
		? {
				kind,
				title: label,
				description: "Fill in the missing settings to render it.",
				action: "Open settings",
				hint: "Settings",
				run: "settings",
				multiple: false,
			}
		: { kind, ...BLANK_COPY[kind] };
