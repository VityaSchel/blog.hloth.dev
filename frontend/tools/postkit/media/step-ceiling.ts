import type { Plan } from "./plan";

const SECOND = 1000;

export const STILL_CEILING = 180 * SECOND;
export const HDR_CEILING = 300 * SECOND;
export const VIDEO_FLOOR = 120 * SECOND;
export const VIDEO_FACTOR = 8;

export type CeilingOf = (plan: Plan) => number;

export const stepCeiling: CeilingOf = (plan) => {
	if (plan.kind === "hdr") return HDR_CEILING;
	if (plan.kind === "still") return STILL_CEILING;
	return Math.max(VIDEO_FLOOR, VIDEO_FACTOR * (plan.duration ?? 0) * SECOND);
};

const secondsOf = (milliseconds: number) =>
	Number((milliseconds / SECOND).toFixed(milliseconds < SECOND ? 2 : 0));

export class StepCeilingHit extends Error {
	readonly step: string;
	readonly seconds: number;
	constructor(step: string, milliseconds: number) {
		const seconds = secondsOf(milliseconds);
		super(`postkit: step ceiling: ${step} ran past ${seconds} s`);
		this.name = "StepCeilingHit";
		this.step = step;
		this.seconds = seconds;
	}
}

export const withinCeiling = async <T>(
	step: string,
	milliseconds: number,
	signal: AbortSignal | undefined,
	work: (signal: AbortSignal) => Promise<T>,
): Promise<T> => {
	const timer = AbortSignal.timeout(milliseconds);
	const bounded = signal ? AbortSignal.any([signal, timer]) : timer;
	try {
		return await work(bounded);
	} catch (error) {
		if (timer.aborted && !signal?.aborted)
			throw new StepCeilingHit(step, milliseconds);
		throw error;
	}
};
