import { Plugin } from "prosemirror-state";
import {
	resolveShortcut,
	type Platform,
} from "blog.hloth.dev-shared/src/shortcut-format";
import { matchesShortcut } from "./match";
import { platform as currentPlatform } from "./platform";
import { entriesIn } from "./registry";
import { keysOn, type CommandEntry } from "./types";

const physical = (keys: string, platform: Platform) => {
	const { meta, ctrl, alt } = resolveShortcut(keys, platform);
	return meta || ctrl || alt;
};

export const physicalBindings = (platform: Platform, entries: CommandEntry[]) =>
	entries.flatMap((entry) => {
		const run = entry.run;
		return run
			? keysOn(entry, platform)
					.filter((keys) => physical(keys, platform))
					.map((keys) => ({ keys, run }))
			: [];
	});

export const codeKeys = (
	platform = currentPlatform,
	entries = entriesIn("text"),
) => {
	const bindings = physicalBindings(platform, entries);
	return new Plugin({
		props: {
			handleKeyDown(view, event) {
				if (event.isComposing) return false;
				const found = bindings.find(({ keys }) =>
					matchesShortcut(event, keys, platform),
				);
				return found ? found.run(view.state, view.dispatch, view) : false;
			},
		},
	});
};
