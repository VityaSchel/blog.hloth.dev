import { execFileSync } from "node:child_process";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { listeners } from "./server-restart";
import { readMarker, tryRoots, type TryMarker } from "./try-root";

const STOP_TIMEOUT_MS = 30_000;

export type RootState = "stale" | "running" | "orphan";

const alive = (pid: number) => {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
};

const groupAlive = (group: number) => alive(-group);

const signalGroup = (group: number, signal: NodeJS.Signals) => {
	try {
		process.kill(-group, signal);
	} catch {
		return;
	}
};

const groupOf = (pid: number) => {
	try {
		return Number(
			execFileSync("ps", ["-o", "pgid=", "-p", String(pid)]).toString(),
		);
	} catch {
		return NaN;
	}
};

export const rootState = (marker: TryMarker | null): RootState => {
	if (!marker) return "stale";
	if (alive(marker.pid)) return "running";
	if (marker.server && groupAlive(marker.server)) return "orphan";
	return "stale";
};

export const inUse = (root: string) => rootState(readMarker(root)) !== "stale";

const servesPort = (marker: TryMarker) =>
	listeners(marker.port).some((pid) => groupOf(pid) === marker.server);

const stopOrphan = async (marker: TryMarker) => {
	if (!marker.server || !servesPort(marker)) return false;
	const group = marker.server;
	const started = Date.now();
	signalGroup(group, "SIGTERM");
	while (groupAlive(group)) {
		if (Date.now() - started > STOP_TIMEOUT_MS) signalGroup(group, "SIGKILL");
		await new Promise((resolve) => setTimeout(resolve, 250));
	}
	return true;
};

export const cleanTryRoots = async (parent = tmpdir()) => {
	const removed: string[] = [];
	const kept: string[] = [];
	const stopped: string[] = [];
	for (const root of await tryRoots(parent)) {
		const marker = readMarker(root);
		const state = rootState(marker);
		if (
			state === "running" ||
			(state === "orphan" && !(await stopOrphan(marker!)))
		) {
			kept.push(root);
			continue;
		}
		if (state === "orphan") stopped.push(root);
		await rm(root, { recursive: true, force: true });
		removed.push(root);
	}
	return { removed, kept, stopped };
};
