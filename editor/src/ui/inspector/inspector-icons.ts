import type { Component } from "svelte";
import GalleryHorizontal from "@lucide/svelte/icons/gallery-horizontal";
import Globe from "@lucide/svelte/icons/globe";
import Image from "@lucide/svelte/icons/image";
import Images from "@lucide/svelte/icons/images";
import LayoutGrid from "@lucide/svelte/icons/layout-grid";
import MessageSquare from "@lucide/svelte/icons/message-square";
import MonitorPlay from "@lucide/svelte/icons/monitor-play";
import Paperclip from "@lucide/svelte/icons/paperclip";
import Settings from "@lucide/svelte/icons/settings-2";
import Smile from "@lucide/svelte/icons/smile";
import Sticker from "@lucide/svelte/icons/sticker";
import Superscript from "@lucide/svelte/icons/superscript";
import Video from "@lucide/svelte/icons/video";

type Icon = Component<{ class?: string; "aria-hidden"?: "true" }>;

const ICONS: Record<string, Icon> = {
	Image,
	Video,
	Carousel: GalleryHorizontal,
	Gallery: LayoutGrid,
	Panorama: Images,
	Embed: MonitorPlay,
	RichLink: Globe,
	Attachments: Paperclip,
	Callout: MessageSquare,
	Emoji: Smile,
	InlineImage: Sticker,
	footnoteReference: Superscript,
};

export const inspectorIcon = (name: string, nodeType?: string): Icon =>
	ICONS[nodeType ?? ""] ?? ICONS[name] ?? Settings;
