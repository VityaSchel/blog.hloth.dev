import { Plugin } from "prosemirror-state";
import {
	normalizeShortcut,
	resolveShortcut,
	type Platform,
} from "blog.hloth.dev-shared/src/shortcut-format";
import { matchesShortcut, type KeyInput } from "./match";
import { platform as currentPlatform } from "./platform";
import { registry } from "./registry";
import { keysOn, type CommandEntry } from "./types";

const NATIVE_EDITING = [
	"Mod-z",
	"Mod-Shift-z",
	"Mod-a",
	"Mod-c",
	"Mod-x",
	"Mod-v",
];

const NAVIGATION = ["Mod-ArrowLeft", "Mod-ArrowRight", "Mod-[", "Mod-]"];

const NATIVE_IN_TEXT = new Set([
	"ArrowUp",
	"ArrowDown",
	"ArrowLeft",
	"ArrowRight",
	"Home",
	"End",
	"PageUp",
	"PageDown",
	"Tab",
	"Escape",
	"Backspace",
	"Delete",
]);

const TEXT_FIELDS =
	"textarea, input:not([type=button], [type=checkbox], [type=color], [type=file], [type=image], [type=radio], [type=range], [type=reset], [type=submit])";

export const swallowedKeys = (entries: CommandEntry[], platform: Platform) => {
	const native = new Set(
		NATIVE_EDITING.map((keys) => normalizeShortcut(keys, platform)),
	);
	const chords = new Map<string, string>();
	for (const keys of entries.flatMap((entry) => keysOn(entry, platform))) {
		const { meta, ctrl, alt } = resolveShortcut(keys, platform);
		const chord = normalizeShortcut(keys, platform);
		if ((meta || ctrl || alt) && !native.has(chord)) chords.set(chord, keys);
	}
	return [...chords.values()];
};

const editsText = (target: EventTarget | null) =>
	target instanceof HTMLElement &&
	(target.isContentEditable || target.matches(TEXT_FIELDS));

export const shouldSwallow = (
	event: KeyInput & Pick<KeyboardEvent, "target">,
	keys: string[],
	platform: Platform,
) => {
	if (!editsText(event.target))
		return [...keys, ...NAVIGATION].some((own) =>
			matchesShortcut(event, own, platform),
		);
	return (
		!NATIVE_IN_TEXT.has(event.key) &&
		keys.some((own) => matchesShortcut(event, own, platform))
	);
};

export const swallowGuard = (
	entries = registry,
	platform = currentPlatform,
) => {
	const keys = swallowedKeys(entries, platform);
	return new Plugin({
		view(view) {
			const host = view.dom.ownerDocument.defaultView;
			const onkeydown = (event: KeyboardEvent) => {
				if (event.defaultPrevented || event.isComposing) return;
				if (shouldSwallow(event, keys, platform)) event.preventDefault();
			};
			host?.addEventListener("keydown", onkeydown);
			return { destroy: () => host?.removeEventListener("keydown", onkeydown) };
		},
	});
};
