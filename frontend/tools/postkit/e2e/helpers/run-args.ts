const WORKERS = /^(?:--workers|-j)(?:=(.*))?$/;
const PROJECT = /^--project(?:=(.*))?$/;

export const workersFlag = (args: string[]) => {
	const rest: string[] = [];
	let workers: number | undefined;
	for (let index = 0; index < args.length; index += 1) {
		const match = WORKERS.exec(args[index]);
		const glued = /^-j(\d+)$/.exec(args[index]);
		if (!match && !glued) {
			rest.push(args[index]);
			continue;
		}
		const value = glued?.[1] ?? match?.[1] ?? args[++index];
		const parsed = Number(value);
		if (!Number.isInteger(parsed) || parsed < 1)
			throw new Error(`[e2e] --workers takes a whole number, got ${value}`);
		workers = parsed;
	}
	return { rest, workers };
};

export const projectFlag = (args: string[], known: string[]) => {
	const rest: string[] = [];
	const names: string[] = [];
	let found = false;
	for (let index = 0; index < args.length; index += 1) {
		const match = PROJECT.exec(args[index]);
		if (!match) {
			rest.push(args[index]);
			continue;
		}
		found = true;
		if (match[1] !== undefined) {
			names.push(...match[1].split(","));
			continue;
		}
		if (index + 1 < args.length) names.push(args[++index]);
		while (index + 1 < args.length && known.includes(args[index + 1]))
			names.push(args[++index]);
	}
	return { rest, projects: found ? names : null };
};
