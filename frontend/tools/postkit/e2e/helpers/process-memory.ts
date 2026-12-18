import { execFile } from "node:child_process";
import { availableMemoryGb } from "./resources";

export type MemoryRole = "browser" | "server" | "worker" | "other";

export type MemorySample = {
	at: number;
	availableGb: number;
	mb: Record<MemoryRole, number>;
};

type Row = { pid: number; ppid: number; rss: number; command: string };

const BROWSER =
	/firefox|plugin-container|chrom|headless_shell|webkit|MiniBrowser/i;

const roleOf = (command: string): MemoryRole => {
	if (BROWSER.test(command)) return "browser";
	if (/\bbun\b|astro/.test(command)) return "server";
	if (/\bnode\b/.test(command)) return "worker";
	return "other";
};

const listProcesses = () =>
	new Promise<Row[]>((resolve) =>
		execFile(
			"ps",
			["-A", "-o", "pid=,ppid=,rss=,comm="],
			{ maxBuffer: 16 * 1024 * 1024 },
			(error, stdout) => {
				if (error) return resolve([]);
				resolve(
					stdout
						.split("\n")
						.map((line) => /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(line))
						.filter((match) => match !== null)
						.map(([, pid, ppid, rss, command]) => ({
							pid: Number(pid),
							ppid: Number(ppid),
							rss: Number(rss),
							command: command!,
						})),
				);
			},
		),
	);

const INHERITED: MemoryRole[] = ["browser", "server"];

const descendantRoles = (rows: Row[], root: number) => {
	const children = new Map<number, Row[]>();
	for (const row of rows)
		children.set(row.ppid, [...(children.get(row.ppid) ?? []), row]);
	const found: { row: Row; role: MemoryRole }[] = [];
	const queue: { pid: number; role?: MemoryRole }[] = [{ pid: root }];
	while (queue.length) {
		const parent = queue.pop()!;
		for (const row of children.get(parent.pid) ?? []) {
			const role =
				parent.role && INHERITED.includes(parent.role)
					? parent.role
					: roleOf(row.command);
			found.push({ row, role });
			queue.push({ pid: row.pid, role });
		}
	}
	return found;
};

export const sampleMemory = async (
	root = process.pid,
): Promise<MemorySample> => {
	const mb: Record<MemoryRole, number> = {
		browser: 0,
		server: 0,
		worker: 0,
		other: 0,
	};
	for (const { row, role } of descendantRoles(await listProcesses(), root))
		mb[role] += row.rss / 1024;
	return { at: Date.now(), availableGb: availableMemoryGb(), mb };
};

export const startSampler = (intervalMs = 2000) => {
	const samples: MemorySample[] = [];
	let busy = false;
	const tick = async () => {
		if (busy) return;
		busy = true;
		samples.push(await sampleMemory());
		busy = false;
	};
	const timer = setInterval(tick, intervalMs);
	timer.unref();
	void tick();
	return {
		samples,
		stop: () => clearInterval(timer),
	};
};
