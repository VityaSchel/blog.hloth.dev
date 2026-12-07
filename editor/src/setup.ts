import { keymap } from "prosemirror-keymap";
import { history } from "prosemirror-history";
import { baseKeymap } from "prosemirror-commands";
import { gapCursor } from "prosemirror-gapcursor";
import { dropCursor } from "prosemirror-dropcursor";
import type { Plugin } from "prosemirror-state";
import { keymapFor } from "./commands/registry";
import { platform } from "./commands/platform";
import { swallowGuard } from "./commands/swallow";
import { codeKeys } from "./commands/code-keys";
import { trailingParagraph } from "./plugins/trailing";
import { emojiClick } from "./plugins/click";
import { componentLock } from "./plugins/component-lock";
import { uploads } from "./plugins/upload";
import { chromeRequests } from "./plugins/chrome";
import { editorInputRules } from "./plugins/input-rules";
import { selectionGuard } from "./plugins/selection-guard";
import { blockMarkGuard } from "./plugins/block-marks";
import { structuralKeys } from "./plugins/keys";
import { lineKeys } from "./plugins/line-keys";
import { codeHighlight } from "./plugins/code-highlight";
import { smartTypography } from "./plugins/smart-typography";
import { blockComponentRuns } from "./plugins/block-component-runs";
import { selectionHighlight } from "./plugins/selection-highlight";
import { tightLists } from "./plugins/tight-lists";
import { footnoteBackrefs } from "./plugins/footnote-backrefs";
import { headingIds } from "./chrome/sections";
import { emptyLineHint } from "./plugins/placeholder";
import { emojiTrigger } from "./plugins/emoji-trigger";
import { tableScrollGutter } from "./plugins/table-gutter";
import { focusSelection } from "./plugins/focus-selection";
import { carouselItemGuard } from "./plugins/carousel-item-guard";
import { itemSelectionPlugin } from "./media/item-selection-plugin";
import { galleryMark } from "./plugins/gallery-mark";
import { pasteUrl } from "./plugins/paste-url";
import { spoofedKeys } from "./plugins/spoofed-keys";
import { autoPreviews } from "./previews/plugin";
import type { PreviewStore } from "./previews/store";

const editorKeymap = {
	...keymapFor("text", platform),
	...structuralKeys,
	...lineKeys,
};

export const editorPlugins = (previews?: PreviewStore): Plugin[] => [
	focusSelection(),
	emojiTrigger(),
	blockMarkGuard(),
	selectionGuard(),
	itemSelectionPlugin(),
	pasteUrl(),
	carouselItemGuard(),
	galleryMark(),
	tightLists(),
	footnoteBackrefs(),
	headingIds(),
	history(),
	spoofedKeys(editorKeymap),
	keymap(editorKeymap),
	codeKeys(),
	spoofedKeys(baseKeymap),
	keymap(baseKeymap),
	dropCursor({ color: false, class: "postkit-dropcursor" }),
	gapCursor(),
	trailingParagraph(),
	emojiClick(),
	componentLock(),
	uploads(),
	chromeRequests(),
	editorInputRules(),
	codeHighlight(),
	smartTypography(),
	blockComponentRuns(),
	selectionHighlight(),
	emptyLineHint(),
	tableScrollGutter(),
	swallowGuard(),
	...(previews ? [autoPreviews(previews)] : []),
];
