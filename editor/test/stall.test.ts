import { describe, expect, test } from "bun:test";
import { DEAD_MS, STALL_MS, stallWatch, type Clock } from "../src/media/stall";
import {
	DEAD_MESSAGE,
	transition,
	type UploadEvent,
	type UploadState,
} from "../src/media/machine";
import { statusText } from "../src/media/card";

const fakeClock = () => {
	let now = 0;
	let serial = 0;
	const timers = new Map<number, { at: number; run: () => void }>();
	const clock: Clock = {
		set: (run, ms) => {
			timers.set(++serial, { at: now + ms, run });
			return serial;
		},
		clear: (timer) => void timers.delete(timer as number),
	};
	const advance = (ms: number) => {
		const end = now + ms;
		for (;;) {
			const due = [...timers.entries()]
				.filter(([, timer]) => timer.at <= end)
				.sort(([, a], [, b]) => a.at - b.at)[0];
			if (!due) break;
			timers.delete(due[0]);
			now = due[1].at;
			due[1].run();
		}
		now = end;
	};
	return { clock, advance, pending: () => timers.size };
};

const card = () => {
	const { clock, advance, pending } = fakeClock();
	let state: UploadState = {
		phase: "converting",
		route: "still",
		done: 0,
		total: 1,
	};
	const send = (event: UploadEvent) => (state = transition(state, event));
	const watch = stallWatch(
		{
			onStall: () => send({ type: "stall" }),
			onDead: () => send({ type: "dead" }),
		},
		clock,
	);
	watch.alive();
	return { watch, advance, pending, send, state: () => state };
};

describe("stall watch on an injected clock", () => {
	test("the limits are 20 s and 60 s", () => {
		expect(STALL_MS).toBe(20_000);
		expect(DEAD_MS).toBe(60_000);
	});

	test("no poll answer for 20 s reads stalled, 60 s reads failed", () => {
		const { advance, state } = card();
		advance(STALL_MS - 1);
		expect(state().phase).toBe("converting");
		advance(1);
		expect(state().phase).toBe("stalled");
		expect(statusText(state())).toBe("No word from the dev server for 20 s");
		advance(DEAD_MS - STALL_MS - 1);
		expect(state().phase).toBe("stalled");
		advance(1);
		expect(state()).toEqual({ phase: "failed", message: DEAD_MESSAGE });
		expect(statusText(state())).toBe("The dev server stopped responding.");
	});

	test("a returned poll clears the stall and restarts both limits", () => {
		const { advance, send, state, watch } = card();
		advance(STALL_MS + 5_000);
		expect(state().phase).toBe("stalled");
		watch.alive();
		send({
			type: "job",
			status: {
				id: "j",
				revision: 2,
				phase: "finishing",
				ahead: 0,
				progress: { phase: "finishing" },
			},
		});
		expect(state()).toEqual({ phase: "finishing" });
		advance(STALL_MS - 1);
		expect(state().phase).toBe("finishing");
		advance(DEAD_MS - STALL_MS);
		expect(state().phase).toBe("stalled");
		advance(STALL_MS);
		expect(state().phase).toBe("failed");
	});

	test("answers every 15 s never stall", () => {
		const { advance, state, watch } = card();
		for (let poll = 0; poll < 10; poll++) {
			advance(15_000);
			watch.alive();
		}
		expect(state().phase).toBe("converting");
	});

	test("stop clears every timer", () => {
		const { advance, pending, state, watch } = card();
		expect(pending()).toBe(2);
		watch.stop();
		expect(pending()).toBe(0);
		advance(DEAD_MS * 2);
		expect(state().phase).toBe("converting");
	});
});
