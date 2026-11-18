export type DragStats = {
	events: number;
	frames: number;
	measures: number;
	updates: number;
	updatesAfterDrop: number;
	handlerP95: number;
	frameP95: number;
	p95: number;
	max: number;
	ended: boolean;
};

const percentile = (samples: number[], rank: number) => {
	if (!samples.length) return 0;
	const sorted = [...samples].sort((a, b) => a - b);
	return sorted[
		Math.min(sorted.length - 1, Math.ceil(rank * sorted.length) - 1)
	];
};

let latest: (() => DragStats) | null = null;

export const latestDragStats = () => latest?.() ?? null;

export const dragMeter = () => {
	const handlers: number[] = [];
	const frames: number[] = [];
	const stats: DragStats = {
		events: 0,
		frames: 0,
		measures: 0,
		updates: 0,
		updatesAfterDrop: 0,
		handlerP95: 0,
		frameP95: 0,
		p95: 0,
		max: 0,
		ended: false,
	};
	const refresh = () => {
		stats.events = handlers.length;
		stats.frames = frames.length;
		stats.handlerP95 = percentile(handlers, 0.95);
		stats.frameP95 = percentile(frames, 0.95);
		stats.p95 = Math.max(stats.handlerP95, stats.frameP95);
		stats.max = Math.max(0, ...handlers, ...frames);
	};
	const timed =
		(samples: number[]) =>
		<T>(work: () => T): T => {
			const started = performance.now();
			try {
				return work();
			} finally {
				samples.push(performance.now() - started);
			}
		};
	latest = () => {
		refresh();
		return stats;
	};
	return {
		handler: timed(handlers),
		frame: timed(frames),
		measured: () => void (stats.measures += 1),
		updated: () => {
			if (stats.ended) stats.updatesAfterDrop += 1;
			else stats.updates += 1;
		},
		end: () => void (stats.ended = true),
	};
};

export type DragMeter = ReturnType<typeof dragMeter>;
