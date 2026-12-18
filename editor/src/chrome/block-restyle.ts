import { styleByKey } from "./styles";
import { turnSelectedInto } from "./block-selection-commands";
import { blockEntry } from "../commands/entries/blocks";
import { registry } from "../commands/registry";

const STYLE_ENTRIES = [
	"paragraph",
	"heading1",
	"heading2",
	"heading3",
	"heading4",
	"heading5",
	"heading6",
	"orderedList",
	"bulletList",
	"quote",
	"codeBlock",
];

const STYLE_KEYS: Record<string, string> = {
	quote: "blockquote",
};

export const restyleEntries = () =>
	STYLE_ENTRIES.flatMap((name) => {
		const shown = registry.find((entry) => entry.id === `style.${name}`);
		if (!shown) return [];
		const { label, command } = styleByKey(STYLE_KEYS[name] ?? name);
		return [
			blockEntry(
				`block.style.${name}`,
				label,
				shown.keys,
				turnSelectedInto(command),
			),
		];
	});
