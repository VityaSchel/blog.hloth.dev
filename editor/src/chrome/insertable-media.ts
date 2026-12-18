import type { LucideIcon } from "@lucide/svelte";
import GalleryHorizontal from "@lucide/svelte/icons/gallery-horizontal";
import Globe from "@lucide/svelte/icons/globe";
import Image from "@lucide/svelte/icons/image";
import Images from "@lucide/svelte/icons/images";
import Sticker from "@lucide/svelte/icons/sticker";
import LayoutGrid from "@lucide/svelte/icons/layout-grid";
import MessageSquareQuote from "@lucide/svelte/icons/message-square-quote";
import MonitorPlay from "@lucide/svelte/icons/monitor-play";
import Paperclip from "@lucide/svelte/icons/paperclip";
import Smile from "@lucide/svelte/icons/smile";
import Video from "@lucide/svelte/icons/video";
import type { Insertable, UploadAs } from "./insertables";
import { componentNodeOf } from "./insert-nodes";

type Row = [icon: LucideIcon, label: string, description: string];

const upload = (
	as: UploadAs,
	[icon, label, description]: Row,
	verb: string,
	accept: "image" | "video" | "media",
	multiple: boolean,
	keywords: string[],
): Insertable => ({
	kind: "upload",
	id: as,
	icon,
	label,
	description,
	verb,
	keywords,
	accept,
	multiple,
	as,
});

const component = (
	name: string,
	[icon, label, description]: Row,
	keywords: string[],
	select = false,
): Insertable => ({
	kind: "block",
	id: name[0].toLowerCase() + name.slice(1),
	icon,
	label,
	description,
	verb: "Insert",
	keywords,
	placement: "top",
	create: componentNodeOf(name),
	select,
});

export const mediaRows: Insertable[] = [
	upload(
		"image",
		[Image, "Image", "Any photo, re-encoded as AVIF"],
		"Choose images…",
		"image",
		true,
		["img", "pic", "photo", "picture"],
	),
	upload(
		"video",
		[Video, "Video", "Saved as AV1 and HEVC"],
		"Choose a video…",
		"video",
		false,
		["vid", "movie", "mov"],
	),
	upload(
		"carousel",
		[GalleryHorizontal, "Carousel", "Images or videos in a strip"],
		"Choose files…",
		"media",
		true,
		["slides"],
	),
	upload(
		"gallery",
		[LayoutGrid, "Gallery", "Images or videos in a grid"],
		"Choose files…",
		"media",
		true,
		["grid", "album", "photos"],
	),
	upload(
		"panorama",
		[Images, "Panorama", "One wide image, full bleed"],
		"Choose an image…",
		"image",
		false,
		["wide", "pano"],
	),
	upload(
		"inline",
		[Sticker, "Inline image", "Picture at text size, like an emoji"],
		"Choose an image…",
		"image",
		false,
		["glyph", "icon", "sticker"],
	),
];

export const blockRows: Insertable[] = [
	component(
		"Callout",
		[MessageSquareQuote, "Callout", "Note with an emoji"],
		["note", "tip", "warning"],
	),
	component(
		"Embed",
		[MonitorPlay, "Embed", "YouTube, Spotify, X and more"],
		["yt", "youtube", "spotify", "tweet", "iframe"],
		true,
	),
	component(
		"RichLink",
		[Globe, "Rich link", "Preview card for a URL"],
		["link", "card", "bookmark"],
		true,
	),
	component(
		"Attachments",
		[Paperclip, "Attachments", "Links behind the paywall"],
		["files", "downloads"],
	),
	{
		kind: "emoji",
		id: "emoji",
		icon: Smile,
		label: "Emoji",
		description: "Inline custom emoji",
		verb: "Pick an emoji",
		trigger: ":name",
		keywords: [],
	},
];
