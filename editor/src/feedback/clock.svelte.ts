export type FeedbackClock = {
	now: () => number;
	setTimeout: (run: () => void, ms: number) => unknown;
	clearTimeout: (handle: unknown) => void;
};

export const systemClock: FeedbackClock = {
	now: () => Date.now(),
	setTimeout: (run, ms) => globalThis.setTimeout(run, ms),
	clearTimeout: (handle) =>
		globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

export const frozenClock = (time: number): FeedbackClock => ({
	now: () => time,
	setTimeout: () => undefined,
	clearTimeout: () => undefined,
});

let active = $state.raw(systemClock);

export const feedbackClock = (): FeedbackClock => active;

export const useFeedbackClock = (clock: FeedbackClock) => {
	const previous = active;
	active = clock;
	return () => {
		active = previous;
	};
};

const TIME = new Intl.DateTimeFormat("en-GB", {
	hour: "2-digit",
	minute: "2-digit",
	second: "2-digit",
	hour12: false,
});

export const clockTime = (time: number) => TIME.format(time);
