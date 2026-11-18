export const STALL_MS = 20_000;
export const DEAD_MS = 60_000;

export type Clock = {
	set: (run: () => void, ms: number) => unknown;
	clear: (timer: unknown) => void;
};

export const systemClock: Clock = {
	set: (run, ms) => setTimeout(run, ms),
	clear: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
};

export type StallHandlers = { onStall: () => void; onDead: () => void };

export const stallWatch = (
	{ onStall, onDead }: StallHandlers,
	clock: Clock = systemClock,
) => {
	let timers: unknown[] = [];
	const stop = () => {
		for (const timer of timers) clock.clear(timer);
		timers = [];
	};
	return {
		alive: () => {
			stop();
			timers = [clock.set(onStall, STALL_MS), clock.set(onDead, DEAD_MS)];
		},
		stop,
	};
};
