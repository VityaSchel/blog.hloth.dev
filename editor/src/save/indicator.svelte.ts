import { toasts } from "../feedback/toasts";
import type { SaveState } from "./log.svelte";

export { TOASTER } from "../feedback/toast-catalog";

const SLOW_SAVE_MS = 800;
const SAVING = "Saving…";
const LABELS: Record<Exclude<SaveState, "saving">, string> = {
	idle: "Saved",
	saved: "Saved",
	error: "Retrying",
	offline: "Server offline",
	conflict: "Changed elsewhere — choose a copy",
	diverged: "Out of sync — reloading",
};
const FAILING = new Set<SaveState>(["error", "offline"]);
const QUIET = new Set<SaveState>(["idle", "saved"]);

export const createIndicator = (
	current: () => SaveState,
	failure: () => string | null,
) => {
	const state = $state({ label: LABELS.idle, visible: true, quiet: true });

	$effect(() => {
		if (failure()) toasts.headerSaveFailed();
		else toasts.headerSaved();
	});

	let failing: SaveState | null = null;
	$effect(() => {
		const value = current();
		if (FAILING.has(value)) {
			if (failing === value) return;
			failing = value;
			if (value === "offline") toasts.saveOffline();
			else toasts.saveRetrying();
		} else if (value !== "saving" && failing) {
			failing = null;
			toasts.saveRecovered();
		}
	});

	$effect(() => {
		const value = current();
		if (value !== "saving") {
			state.label = LABELS[value];
			state.quiet = QUIET.has(value);
			return;
		}
		const timer = setTimeout(() => {
			state.label = SAVING;
			state.quiet = false;
		}, SLOW_SAVE_MS);
		return () => clearTimeout(timer);
	});

	return state;
};
