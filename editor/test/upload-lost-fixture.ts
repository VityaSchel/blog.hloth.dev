import { afterAll } from "bun:test";
import type { Clock } from "../src/media/stall";

export class FakeRequest {
	static last: FakeRequest;
	upload: { onprogress?: (event: ProgressEvent) => void } = {};
	onload?: () => void;
	onerror?: () => void;
	onabort?: () => void;
	responseText = "";
	status = 0;
	constructor() {
		FakeRequest.last = this;
	}
	open() {}
	send() {}
	abort() {
		this.onabort?.();
	}
	answer(status: number, text: string) {
		this.status = status;
		this.responseText = text;
		this.onload?.();
	}
}

export type Poll = { answer: (response: Response) => void; refuse: () => void };

export const polls: Poll[] = [];
const original = { fetch: globalThis.fetch, xhr: globalThis.XMLHttpRequest };
globalThis.XMLHttpRequest = FakeRequest as unknown as typeof XMLHttpRequest;
globalThis.fetch = ((_: string, init?: RequestInit) => {
	if (init?.method === "DELETE")
		return Promise.reject(new Error("connection refused"));
	return new Promise<Response>((resolve, reject) => {
		init?.signal?.addEventListener("abort", () => reject(new Error("abort")));
		polls.push({
			answer: resolve,
			refuse: () => reject(new Error("connection refused")),
		});
	});
}) as typeof fetch;
afterAll(() => {
	globalThis.fetch = original.fetch;
	globalThis.XMLHttpRequest = original.xhr;
});

export const fakeClock = () => {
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
		now += ms;
		for (const [id, timer] of [...timers].sort(([, a], [, b]) => a.at - b.at))
			if (timer.at <= now && timers.delete(id)) timer.run();
	};
	return { clock, advance };
};
