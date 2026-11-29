import type { Component } from "svelte";
import GalleryHorizontal from "@lucide/svelte/icons/gallery-horizontal";
import LayoutGrid from "@lucide/svelte/icons/layout-grid";
import Globe from "@lucide/svelte/icons/globe";
import Image from "@lucide/svelte/icons/image";
import Images from "@lucide/svelte/icons/images";
import MonitorPlay from "@lucide/svelte/icons/monitor-play";
import Paperclip from "@lucide/svelte/icons/paperclip";
import Settings from "@lucide/svelte/icons/settings-2";
import Video from "@lucide/svelte/icons/video";
import type { BlankKind } from "../../nodeviews/states";

type Icon = Component<{
	class?: string;
	strokeWidth?: number;
	"aria-hidden"?: "true";
}>;

export const BLANK_ICONS: Record<BlankKind, Icon> = {
	image: Image,
	video: Video,
	carousel: GalleryHorizontal,
	gallery: LayoutGrid,
	panorama: Images,
	embed: MonitorPlay,
	richlink: Globe,
	attachments: Paperclip,
	settings: Settings,
};
