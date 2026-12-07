import type {
	RenderItem,
	RenderOutcome,
	RenderRequest,
	RenderResult,
} from "../api";

type Waiter = (outcome: RenderOutcome) => void;

type Entry = { request: RenderRequest; waiters: Waiter[]; attempts?: number };

const renderKey = (request: RenderRequest) =>
	JSON.stringify([request.name, request.attributes, request.children ?? ""]);

const BATCH_SIZE = 32;
const VISIBILITY_PX = 1500;
const VISIBILITY_MARGIN = `${VISIBILITY_PX}px 0px`;
const RETRIES = 2;
const RETRY_DELAY = 800;
const REQUEST_TIMEOUT = 20_000;

const nearViewport = (element: Element) => {
	if (!element.isConnected) return false;
	const box = element.getBoundingClientRect();
	return (
		box.bottom >= -VISIBILITY_PX &&
		box.top <= innerHeight + VISIBILITY_PX &&
		box.right >= 0 &&
		box.left <= innerWidth
	);
};

export class RenderQueue {
	private cache = new Map<string, RenderOutcome>();
	private waiting = new Map<string, Entry>();
	private delayed = 0;
	private gated = new Map<Element, () => void>();
	private unseen = new Set<Element>();
	private observer?: IntersectionObserver;
	private inFlight = 0;
	private scheduled = false;

	constructor(private slug: string) {}

	pending() {
		const near = [...this.gated.keys()].filter(nearViewport).length;
		return (
			this.waiting.size + this.inFlight + this.unseen.size + this.delayed + near
		);
	}

	render(request: RenderRequest): Promise<RenderOutcome> {
		const key = renderKey(request);
		const cached = this.cache.get(key);
		if (cached) return Promise.resolve(cached);
		return new Promise((resolve) => {
			const entry = this.waiting.get(key);
			if (entry) entry.waiters.push(resolve);
			else this.waiting.set(key, { request, waiters: [resolve] });
			this.schedule();
		});
	}

	whenVisible(
		element: Element,
		request: RenderRequest,
	): Promise<RenderOutcome> {
		const cached = this.cache.get(renderKey(request));
		if (cached) return Promise.resolve(cached);
		return new Promise((resolve) => {
			this.gated.set(element, () => void this.render(request).then(resolve));
			this.observe(element);
		});
	}

	release(element: Element) {
		this.gated.delete(element);
		this.unseen.delete(element);
		this.observer?.unobserve(element);
	}

	private observe(element: Element) {
		this.observer ??= new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					this.unseen.delete(entry.target);
					if (!entry.isIntersecting) continue;
					const start = this.gated.get(entry.target);
					this.release(entry.target);
					start?.();
				}
			},
			{ rootMargin: VISIBILITY_MARGIN },
		);
		this.unseen.add(element);
		this.observer.observe(element);
	}

	private schedule() {
		if (this.scheduled) return;
		this.scheduled = true;
		requestAnimationFrame(() => {
			this.scheduled = false;
			void this.flush();
		});
	}

	private async flush() {
		if (this.inFlight || !this.waiting.size) return;
		const batch = [...this.waiting.entries()].slice(0, BATCH_SIZE);
		for (const [key] of batch) this.waiting.delete(key);
		this.inFlight += batch.length;
		const results = await this.post(
			batch.map(([key, { request }]) => ({ key, ...request })),
		);
		for (const [key, entry] of batch) {
			const outcome = results[key] ?? {
				status: "error",
				message: "missing result",
			};
			if (outcome.status !== "ok" && (entry.attempts ?? 0) < RETRIES) {
				this.retry(key, entry);
				continue;
			}
			if (outcome.status === "ok" && !outcome.preview)
				this.cache.set(key, outcome);
			for (const waiter of entry.waiters) waiter(outcome);
		}
		this.inFlight -= batch.length;
		if (this.waiting.size) this.schedule();
	}

	private retry(key: string, entry: Entry) {
		this.delayed += 1;
		setTimeout(() => {
			this.delayed -= 1;
			const current = this.waiting.get(key);
			if (current) current.waiters.push(...entry.waiters);
			else
				this.waiting.set(key, {
					...entry,
					attempts: (entry.attempts ?? 0) + 1,
				});
			this.schedule();
		}, RETRY_DELAY);
	}

	private async post(items: RenderItem[]): Promise<RenderResult["results"]> {
		try {
			const response = await fetch("/_editor/render", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ slug: this.slug, items }),
				signal: AbortSignal.timeout(REQUEST_TIMEOUT),
			});
			if (!response.ok) throw new Error(`render failed: ${response.status}`);
			return ((await response.json()) as RenderResult).results;
		} catch (error) {
			return Object.fromEntries(
				items.map((item) => [
					item.key,
					{ status: "error", message: String(error) } as const,
				]),
			);
		}
	}
}
