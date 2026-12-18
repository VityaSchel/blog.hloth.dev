import type { Story } from "./registry";
import hintTooltip from "./stories/hint-tooltip.stories";
import blockGutter from "./stories/block-gutter.stories";
import blockMenu from "./stories/block-menu.stories";
import styleList from "./stories/style-list.stories";
import formList from "./stories/form-list.stories";
import blockSelection from "./stories/block-selection.stories";
import insertPalette from "./stories/insert-palette.stories";
import slashPalette from "./stories/slash-palette.stories";
import pasteMenu from "./stories/paste-menu.stories";
import formattingToolbar from "./stories/formatting-toolbar.stories";
import linkEditor from "./stories/link-editor.stories";
import inspectorShell from "./stories/inspector-shell.stories";
import sourceDialog from "./stories/source-dialog.stories";
import statusPill from "./stories/status-pill.stories";
import conflictDialog from "./stories/conflict-dialog.stories";
import toast from "./stories/toast.stories";
import uploadCard from "./stories/upload-card.stories";
import assetField from "./stories/asset-field.stories";
import blankCards from "./stories/blank-cards.stories";
import componentSelection from "./stories/component-selection.stories";
import carouselStory from "./stories/carousel.stories";
import carouselItems from "./stories/carousel-items.stories";
import galleryStory from "./stories/gallery.stories";
import imageBlur from "./stories/image-blur.stories";
import albumItems from "./stories/album-items.stories";
import title from "./stories/title.stories";
import fieldText from "./stories/field-text.stories";
import fieldProse from "./stories/field-prose.stories";
import fieldSwitch from "./stories/field-switch.stories";

export const catalog: Story[] = [
	hintTooltip,
	blockGutter,
	blockMenu,
	styleList,
	formList,
	blockSelection,
	insertPalette,
	slashPalette,
	pasteMenu,
	formattingToolbar,
	linkEditor,
	inspectorShell,
	sourceDialog,
	statusPill,
	conflictDialog,
	toast,
	uploadCard,
	assetField,
	blankCards,
	componentSelection,
	carouselStory,
	carouselItems,
	galleryStory,
	imageBlur,
	albumItems,
	title,
	fieldText,
	fieldProse,
	fieldSwitch,
];
