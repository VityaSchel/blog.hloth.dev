import type { Clock } from "../src/gallery/fake-media";

export const manualClock = () => {
	let now = 0;
	let next = 0;
	const timers = new Map<number, { at: number; run: () => void }>();
	const clock: Clock = {
		setTimeout: (run, ms) => {
			next += 1;
			timers.set(next, { at: now + ms, run });
			return next;
		},
		clearTimeout: (handle) => timers.delete(handle as number),
	};
	const advance = async (ms: number) => {
		const until = now + ms;
		for (;;) {
			const due = [...timers.entries()]
				.filter(([, timer]) => timer.at <= until)
				.sort(([, a], [, b]) => a.at - b.at)[0];
			if (!due) break;
			timers.delete(due[0]);
			now = due[1].at;
			due[1].run();
			await Promise.resolve();
		}
		now = until;
		await Promise.resolve();
	};
	return { clock, advance, pending: () => timers.size };
};

export const settled = <T>(promise: Promise<T>) => {
	const state: { value?: T; done: boolean } = { done: false };
	void promise.then((value) => {
		state.value = value;
		state.done = true;
	});
	return state;
};

export const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
