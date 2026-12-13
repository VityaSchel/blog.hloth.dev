import type { Plan } from "./plan";

export type ConversionRoute = "still" | "hdr" | "video" | "poster";

export type IngestProgress =
	| { phase: "probing" }
	| {
			phase: "converting";
			route: ConversionRoute;
			done: number;
			total: number;
			step: string;
	  }
	| { phase: "finishing" };

export type ProgressReport = (progress: IngestProgress) => void;

export class Rejected extends Error {
	constructor(
		message: string,
		readonly detail?: string,
	) {
		super(message);
		this.name = "Rejected";
	}
}

export const routeOf = (plan: Plan): ConversionRoute => plan.kind;
