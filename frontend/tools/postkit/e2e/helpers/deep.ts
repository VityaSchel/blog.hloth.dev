export const DEEP = process.env.E2E_DEEP === "1";

export const AUTHOR_WIDTH = 720;

export const gateOr = <T>(all: readonly T[], gate: readonly T[]): T[] =>
	DEEP ? [...all] : [...gate];
