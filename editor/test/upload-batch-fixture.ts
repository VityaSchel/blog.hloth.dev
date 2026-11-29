import {
	isAlbumBlock,
	type Insert,
	type Member,
	type SettleTarget,
} from "../src/media/batch-outcome";
import { assetNode } from "../src/media/place";
import { albumNode } from "../src/media/carousel";

export const IMG: Member = { status: "done", kind: "image" };
export const VID: Member = { status: "done", kind: "video" };
export const WAIT: Member = { status: "pending" };
export const GONE: Member = { status: "canceled" };
export const PDF = "Carousel holds images and videos; notes.pdf is neither";
export const FOLDER = "Folders can't be uploaded. Drop the files inside it.";
export const fail = (name: string, message = "Broken."): Member => ({
	status: "failed",
	name,
	failure: { message, retry: false },
});
export const BAD = fail("b.heic");

export const nodeOf = ({ block, items }: Insert) => {
	const one = (index: number) =>
		assetNode({
			files: [index % 2 && block !== "image" ? "v.webm" : "i.avif"],
			identifiers: [`asset${index}`],
		});
	return isAlbumBlock(block) ? albumNode(block, items.map(one)) : one(items[0]);
};

export const OUTCOMES: [
	string,
	SettleTarget,
	Member[],
	Insert | null,
	number[],
][] = [
	[
		"a gap batch of 3 with 0 done",
		"gap",
		[BAD, fail("c.jpg"), fail("d.jpg")],
		null,
		[0, 1, 2],
	],
	[
		"a gap batch of 3 with 1 done",
		"gap",
		[BAD, IMG, fail("d.jpg")],
		{ block: "image", items: [1], placement: "insert" },
		[0, 2],
	],
	[
		"a gap batch of 3 with 2 done",
		"gap",
		[IMG, BAD, IMG],
		{ block: "carousel", items: [0, 2], placement: "insert" },
		[1],
	],
	[
		"a gap batch of 3 with 3 done",
		"gap",
		[IMG, IMG, IMG],
		{ block: "carousel", items: [0, 1, 2], placement: "insert" },
		[],
	],
	[
		"mixed image and video",
		"gap",
		[IMG, VID],
		{ block: "carousel", items: [0, 1], placement: "insert" },
		[],
	],
	[
		"a PDF among JPEGs",
		"gap",
		[IMG, fail("notes.pdf", PDF), IMG],
		{ block: "carousel", items: [0, 2], placement: "insert" },
		[1],
	],
	[
		"a folder",
		"gap",
		[fail("Trip", FOLDER), IMG],
		{ block: "image", items: [1], placement: "insert" },
		[0],
	],
	[
		"a gallery batch of 3 with 2 done",
		"gallery",
		[IMG, BAD, VID],
		{ block: "gallery", items: [0, 2], placement: "insert" },
		[1],
	],
	[
		"one file picked for a gallery still makes a gallery",
		"gallery",
		[IMG],
		{ block: "gallery", items: [0], placement: "insert" },
		[],
	],
	[
		"a gallery batch with nothing done inserts nothing",
		"gallery",
		[BAD, GONE],
		null,
		[0],
	],
	[
		"a canceled file is neither inserted nor a card",
		"gap",
		[GONE, IMG],
		{ block: "image", items: [1], placement: "insert" },
		[],
	],
	[
		"one image fills a blank Image",
		"blank-image",
		[IMG],
		{ block: "image", items: [0], placement: "fill" },
		[],
	],
	[
		"two files turn a blank Image into a carousel",
		"blank-image",
		[IMG, VID],
		{ block: "carousel", items: [0, 1], placement: "replace" },
		[],
	],
	[
		"a video on a blank Image goes after it",
		"blank-image",
		[VID],
		{ block: "video", items: [0], placement: "after" },
		[],
	],
	[
		"a video fills a blank Video",
		"blank-video",
		[VID, BAD],
		{ block: "video", items: [0], placement: "fill" },
		[1],
	],
	[
		"an image on a blank Video goes after it",
		"blank-video",
		[IMG],
		{ block: "image", items: [0], placement: "after" },
		[],
	],
	[
		"two images on a blank Video form a carousel after it",
		"blank-video",
		[IMG, IMG],
		{ block: "carousel", items: [0, 1], placement: "after" },
		[],
	],
];
