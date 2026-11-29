import type { Platform } from "blog.hloth.dev-shared/src/shortcut-format";
import { matchesEntry } from "../commands/run";
import type { KeyInput } from "../commands/match";
import { platform as detected } from "../commands/platform";
import { physicalCode } from "../commands/key-codes";
import { KEYED, type ActionGroup, type BlockAction } from "./block-actions";

export const menuKeyAction = (
	event: KeyInput,
	groups: ActionGroup[],
	platform: Platform = detected,
): BlockAction | null =>
	groups
		.flat()
		.find(
			(action) =>
				KEYED.includes(action.id) && matchesEntry(event, action.id, platform),
		) ?? null;

const HISTORY_KEYS = new Set(["BracketLeft", "BracketRight"]);
const HISTORY_ARROWS = new Set(["ArrowLeft", "ArrowRight"]);

export const isHistoryChord = (event: KeyInput) =>
	event.metaKey &&
	!event.altKey &&
	!event.ctrlKey &&
	(HISTORY_KEYS.has(physicalCode(event)) || HISTORY_ARROWS.has(event.key));

export const menuKeydown =
	(
		groups: () => ActionGroup[],
		run: (action: BlockAction) => void,
		explain: (action: BlockAction) => void,
	) =>
	(event: KeyboardEvent) => {
		if (event.isComposing) return;
		const action = menuKeyAction(event, groups());
		if (!action && !isHistoryChord(event)) return;
		event.preventDefault();
		event.stopPropagation();
		if (!action) return;
		if (action.enabled) run(action);
		else explain(action);
	};
