import { isSettled, percentOf, statusText, type UploadState } from "./machine";
import { nounOf, type Settled } from "./batch-summary";
import type { UploadNoun } from "../feedback/toast-catalog";

export type Live = Settled & { id: string };

export type ProgressLine = {
	current: number;
	total: number;
	stage: string;
	fraction: number;
	noun: UploadNoun;
};

const QUIET = new Set<UploadState["phase"]>(["waiting", "queued"]);

const shareOf = (state: UploadState) =>
	isSettled(state) ? 1 : (percentOf(state) ?? 0) / 100;

export const workingIds = (members: Live[]) =>
	members.flatMap(({ id, state }) => (isSettled(state) ? [] : [id]));

export const progressLine = (
	members: Live[],
	offScreen: (id: string) => boolean,
): ProgressLine | null => {
	const counted = members.filter(({ state }) => state.phase !== "canceled");
	if (counted.length < 2) return null;
	const working = counted.filter(({ state }) => !isSettled(state));
	if (!working.some(({ id }) => offScreen(id))) return null;
	const lead =
		working.find(({ state }) => !QUIET.has(state.phase)) ?? working[0];
	const settled = counted.length - working.length;
	const share = counted.reduce((sum, { state }) => sum + shareOf(state), 0);
	return {
		current: Math.min(counted.length, settled + 1),
		total: counted.length,
		stage: statusText(lead.state),
		fraction: share / counted.length,
		noun: nounOf(counted),
	};
};

export type ProgressDeps = {
	offScreen: (id: string) => boolean;
	observe: (id: string) => void;
	release: (id: string) => void;
	show: (batch: string, line: ProgressLine) => void;
	dismiss: (batch: string) => void;
	schedule: (run: () => void) => void;
};

export const createProgressTracker = (deps: ProgressDeps) => {
	const batches = new Map<string, Live[]>();
	const shown = new Map<string, string>();
	let pending = false;
	const draw = (batch: string, members: Live[]) => {
		for (const id of workingIds(members)) deps.observe(id);
		const line = progressLine(members, deps.offScreen);
		if (!line) {
			if (shown.delete(batch)) deps.dismiss(batch);
			return;
		}
		const key = JSON.stringify(line);
		if (shown.get(batch) === key) return;
		shown.set(batch, key);
		deps.show(batch, line);
	};
	const refresh = () => {
		pending = false;
		for (const [batch, members] of batches) draw(batch, members);
	};
	const request = () => {
		if (pending) return;
		pending = true;
		deps.schedule(refresh);
	};
	return {
		change: (batch: string, members: Live[]) => {
			batches.set(batch, members);
			request();
		},
		end: (batch: string) => {
			for (const { id } of batches.get(batch) ?? []) deps.release(id);
			batches.delete(batch);
			return shown.delete(batch);
		},
		working: (batch: string) => workingIds(batches.get(batch) ?? []),
		refresh: request,
	};
};

export type ProgressTracker = ReturnType<typeof createProgressTracker>;
