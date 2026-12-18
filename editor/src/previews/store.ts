import type { PreviewResult } from "../api";
import { targetKey, type PreviewTarget } from "./targets";

export type PreviewState =
	| { status: "starting" }
	| { status: "fetching" }
	| { status: "failed"; message: string };

type Listener = (key: string, landed: boolean) => void;
export type PostPreview = (target: PreviewTarget) => Promise<PreviewResult>;

const QUIET_MS = 300;
const REQUEST_TIMEOUT_MS = 180_000;

const answer = async (response: Response): Promise<PreviewResult> => {
	try {
		return (await response.json()) as PreviewResult;
	} catch {
		return {
			status: "failed",
			message: `The editor's server answered ${response.status}.`,
		};
	}
};

export const postPreview: PostPreview = async (target) => {
	try {
		const response = await fetch("/_editor/preview", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(target),
			signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
		});
		return await answer(response);
	} catch {
		return {
			status: "failed",
			message: "The editor's server did not answer.",
		};
	}
};

export class PreviewStore {
	private states = new Map<string, PreviewState>();
	private listeners = new Set<Listener>();

	constructor(
		private post: PostPreview = postPreview,
		private quietMs = QUIET_MS,
	) {}

	stateOf(target: PreviewTarget | null) {
		return target ? this.states.get(targetKey(target)) : undefined;
	}

	pending() {
		let count = 0;
		for (const state of this.states.values())
			if (state.status !== "failed") count += 1;
		return count;
	}

	watch(listener: Listener) {
		this.listeners.add(listener);
		return () => void this.listeners.delete(listener);
	}

	request(target: PreviewTarget, quiet = true) {
		const key = targetKey(target);
		const current = this.states.get(key)?.status;
		if (current === "starting" || current === "fetching") return;
		this.set(key, { status: quiet ? "starting" : "fetching" });
		if (quiet)
			setTimeout(() => {
				if (this.states.get(key)?.status === "starting")
					this.set(key, { status: "fetching" });
			}, this.quietMs);
		void this.post(target).then((result) => this.settle(key, result));
	}

	private settle(key: string, result: PreviewResult) {
		if (result.status === "failed" || result.status === "invalid")
			return this.set(key, { status: "failed", message: result.message });
		this.set(key, undefined, result.status !== "none");
	}

	private set(key: string, state: PreviewState | undefined, landed = false) {
		if (state) this.states.set(key, state);
		else this.states.delete(key);
		for (const listener of this.listeners) listener(key, landed);
	}
}
