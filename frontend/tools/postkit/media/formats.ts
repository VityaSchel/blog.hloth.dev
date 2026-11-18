export type SourceFacts = {
	mimeType: string;
	animated: boolean;
	hdr: boolean;
	extension?: string;
};

const MEDIA_EXTENSION =
	/^\.(jpe?g|heic|heif|avif|png|webp|gif|tiff?|bmp|jxl|mov|mp4|m4v|webm)$/;

export const misnamedMessage = (extension: string) =>
	`This file couldn't be read. Its name ends in ${extension}, but it isn't a photo or a video.`;

const notMedia = (extension = "") =>
	MEDIA_EXTENSION.test(extension)
		? misnamedMessage(extension)
		: `This file isn't an image or a video. ${SUPPORTED_SUMMARY}`;

export type Decoder = "magick" | "imageio";

export type Decision =
	| { route: "video" }
	| { route: "still"; decoder: Decoder }
	| { route: "hdr" }
	| { route: "reject"; message: string };

const MAGICK_READS = new Set([
	"image/jpeg",
	"image/png",
	"image/webp",
	"image/gif",
	"image/tiff",
	"image/bmp",
]);

const UNSUPPORTED: Record<string, string> = {
	"image/svg+xml":
		"SVG is a vector format. Export it as PNG first, or embed it as code.",
};

export const SUPPORTED_SUMMARY =
	"Postkit converts JPEG, HEIC, PNG, WebP, GIF and AVIF photos, and videos.";

export const ANIMATED_MESSAGE =
	"Animated images aren't supported. Export it as an MP4 or WebM and upload the video instead.";

export const decideFormat = (facts: SourceFacts): Decision => {
	const { mimeType } = facts;
	if (mimeType.startsWith("video/")) return { route: "video" };
	if (!mimeType.startsWith("image/"))
		return { route: "reject", message: notMedia(facts.extension) };
	const unsupported = UNSUPPORTED[mimeType];
	if (unsupported) return { route: "reject", message: unsupported };
	if (facts.animated) return { route: "reject", message: ANIMATED_MESSAGE };
	if (facts.hdr) return { route: "hdr" };
	return {
		route: "still",
		decoder: MAGICK_READS.has(mimeType) ? "magick" : "imageio",
	};
};

type ExifRecord = Record<string, unknown>;

const valueOf = (record: ExifRecord, tag: string): unknown => {
	for (const [key, value] of Object.entries(record))
		if (key === tag || key.endsWith(`:${tag}`)) return value;
	return undefined;
};

const moreThanOne = (value: unknown) => Number(value ?? 0) > 1;

export const isAnimated = (record: ExifRecord) =>
	moreThanOne(valueOf(record, "FrameCount")) ||
	moreThanOne(valueOf(record, "AnimationFrames")) ||
	valueOf(record, "AnimationLoopCount") !== undefined ||
	valueOf(record, "MIMEType") === "image/apng" ||
	valueOf(record, "MajorBrand") === "avis";
