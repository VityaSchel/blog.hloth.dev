import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const GATE_TIMINGS = path.join(
	path.dirname(fileURLToPath(import.meta.url)),
	"gate-timings.json",
);

export type GateRecord = {
	label: string;
	startedAt: string;
	status: string;
	workers: number;
	wallS: number;
	guard: { available: number; load: number };
	memory: { peakTotalMb: number; minAvailableGb: number };
	projects: Record<string, unknown>;
};

const readRecords = (file: string): GateRecord[] => {
	if (!existsSync(file)) return [];
	try {
		const parsed = JSON.parse(readFileSync(file, "utf8"));
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
};

export const gateLabel = (startedAt: string) =>
	process.env.E2E_GATE_LABEL ?? `gate-${startedAt.slice(0, 10)}`;

export const recordGate = (record: GateRecord, file = GATE_TIMINGS) => {
	const records = [...readRecords(file), record];
	writeFileSync(file, `${JSON.stringify(records, null, "\t")}\n`);
	return file;
};
