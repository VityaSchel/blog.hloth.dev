import { errorCause } from "./error-causes";
import type { UploadState } from "./machine";

export type Urgency = "polite" | "assertive";
export type Say = (text: string, urgency: Urgency) => void;

export const VOICE_EVERY_MS = 5000;

const counted = (count: number, noun: string) =>
	`${count} ${noun}${count === 1 ? "" : "s"}`;

export const startLine = (count: number) =>
	`Uploading ${counted(count, "file")}`;

export const progressLine = (settled: number, total: number) =>
	`Uploaded ${settled} of ${total}`;

export const endLine = (added: number, nouns: Set<string>) =>
	`Added ${counted(added, nouns.size === 1 ? [...nouns][0] : "file")}`;

export const batchVoice = (
	total: number,
	say: Say,
	now: () => number = Date.now,
) => {
	const phases = new Map<number, UploadState["phase"]>();
	const nouns = new Set<string>();
	let last = now();
	say(startLine(total), "polite");
	return (index: number, state: UploadState, name: string, noun = "image") => {
		phases.set(index, state.phase);
		if (state.phase === "failed")
			say(errorCause(state, name).title, "assertive");
		if (state.phase === "done") nouns.add(noun);
		const settled = phases.size;
		if (settled === total) {
			const added = [...phases.values()].filter((phase) => phase === "done");
			if (added.length) say(endLine(added.length, nouns), "polite");
			return;
		}
		if (now() - last < VOICE_EVERY_MS) return;
		last = now();
		say(progressLine(settled, total), "polite");
	};
};
