import { execFileSync } from "node:child_process";
import { existsSync, statfsSync } from "node:fs";
import { loadavg } from "node:os";

export const GB_PER_WORKER = 1.2;
export const RESERVED_GB = 3;
export const MIN_DISK_GB = 12;
export const DATA_VOLUME = "/System/Volumes/Data";

const GIB = 1024 ** 3;

export const availableMemoryGb = () => {
	try {
		const stats = execFileSync("vm_stat", { encoding: "utf8" });
		const pageSize = Number(/page size of (\d+)/.exec(stats)?.[1] ?? 4096);
		const pages = (label: string) =>
			Number(new RegExp(`Pages ${label}:\\s+(\\d+)`).exec(stats)?.[1] ?? 0);
		return (
			((pages("free") + pages("inactive") + pages("speculative")) * pageSize) /
			GIB
		);
	} catch {
		return Number.POSITIVE_INFINITY;
	}
};

export const freeDiskGb = (volume = DATA_VOLUME) => {
	const target = existsSync(volume) ? volume : "/";
	const { bavail, bsize } = statfsSync(target);
	return (bavail * bsize) / GIB;
};

export const memoryWorkers = (available = availableMemoryGb()) =>
	Math.floor((available - RESERVED_GB) / GB_PER_WORKER);

export const loadWorkers = (load = loadavg()[0]) =>
	load <= 16 ? 4 : load <= 32 ? 2 : 1;

export const autoWorkers = (fallback = 4) => {
	const requested = Number(process.env.E2E_WORKERS ?? fallback);
	return Math.max(1, Math.min(requested, memoryWorkers(), loadWorkers()));
};

export const appliedWorkers = (requested: number, allowed: number) =>
	Math.max(1, Math.min(requested, allowed));

export const SERVER_GB = 1;
export const TWO_SERVER_WORKERS = 4;

export const serversFor = (
	workers: number,
	decided: number,
	available = availableMemoryGb(),
) => {
	const forced = process.env.E2E_SERVERS;
	if (forced) return Math.max(1, Math.min(2, Number(forced)));
	const room = memoryWorkers(available - SERVER_GB) >= workers;
	return decided >= 2 && workers >= TWO_SERVER_WORKERS && room ? 2 : 1;
};

export const workerGuard = () => {
	const available = availableMemoryGb();
	const load = loadavg()[0];
	return {
		available,
		load,
		allowed: Math.max(1, Math.min(memoryWorkers(available), loadWorkers(load))),
	};
};

export const assertDisk = (minimum = MIN_DISK_GB) => {
	const free = freeDiskGb();
	if (free < minimum)
		throw new Error(
			`[e2e] resources low: ${free.toFixed(1)} GB free on ${DATA_VOLUME}, need ${minimum} GB`,
		);
	return free;
};
