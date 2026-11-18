export type ReadyEnv = {
	fonts: () => Promise<unknown>;
	images: () => { decode(): Promise<void> }[];
	pendingRenders: () => number;
	animations: () => number;
	frame: () => Promise<void>;
	now: () => number;
};

export type ReadyReport = {
	ok: boolean;
	waitedMs: number;
	pendingRenders: number;
	animations: number;
};

export const READY_TIMEOUT_MS = 15_000;
const SETTLED_FRAMES = 2;

export const browserEnv = (root: ParentNode = document): ReadyEnv => ({
	fonts: () => document.fonts?.ready ?? Promise.resolve(),
	images: () => [...root.querySelectorAll("img")],
	pendingRenders: () => window.__postkit?.snapshot().pendingRenders ?? 0,
	animations: () =>
		typeof document.getAnimations === "function"
			? document
					.getAnimations()
					.filter(
						(animation) =>
							animation.playState === "running" &&
							animation.timeline === document.timeline,
					).length
			: 0,
	frame: () =>
		new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
	now: () => performance.now(),
});

export const ready = async (
	env: ReadyEnv = browserEnv(),
	timeoutMs = READY_TIMEOUT_MS,
): Promise<ReadyReport> => {
	const started = env.now();
	const report = (ok: boolean): ReadyReport => ({
		ok,
		waitedMs: Math.round(env.now() - started),
		pendingRenders: env.pendingRenders(),
		animations: env.animations(),
	});
	await env.fonts();
	await Promise.all(
		env.images().map((image) => image.decode().catch(() => undefined)),
	);
	let calm = 0;
	while (calm < SETTLED_FRAMES) {
		if (env.now() - started > timeoutMs) return report(false);
		await env.frame();
		const quiet = env.pendingRenders() === 0 && env.animations() === 0;
		calm = quiet ? calm + 1 : 0;
	}
	return report(true);
};
