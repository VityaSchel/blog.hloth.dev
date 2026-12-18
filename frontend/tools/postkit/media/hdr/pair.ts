import { fileURLToPath } from "node:url";
import { run, startable, type ToolStatus } from "../toolchain";
import { buildSwift } from "./build";

export const HDR_PAIR = "hdr-pair";

const hdrPairSource = fileURLToPath(
	new URL("../hdr-pair.swift", import.meta.url),
);

export type HdrReport = { width: number; height: number; headroom: number };

const UNSUPPORTED_EXIT = 2;
const USAGE_EXIT = 64;

export const hdrPairBinary = () => buildSwift(hdrPairSource);

const parseReport = (stdout: string): HdrReport => {
	const report = JSON.parse(stdout.trim().split("\n").at(-1) ?? "");
	if (
		typeof report?.width !== "number" ||
		typeof report?.height !== "number" ||
		typeof report?.headroom !== "number"
	)
		throw new Error(`postkit: unexpected hdr-pair output ${stdout}`);
	return report as HdrReport;
};

export const probeHdr = async (file: string): Promise<HdrReport | null> => {
	const binary = await hdrPairBinary();
	const { stdout, stderr, code } = await run([binary, "probe", file]);
	if (code === UNSUPPORTED_EXIT) return null;
	if (code !== 0)
		throw new Error(`postkit: hdr-pair probe exited ${code}\n${stderr.trim()}`);
	return parseReport(stdout);
};

export const isHdr = (report: HdrReport | null): report is HdrReport =>
	report !== null && report.headroom > 1;

export const hdrPairStatus = async (): Promise<ToolStatus> => {
	try {
		const binary = await hdrPairBinary();
		return await startable(HDR_PAIR, [binary], (code) => code === USAGE_EXIT);
	} catch (error) {
		return {
			tool: HDR_PAIR,
			path: null,
			ok: false,
			detail: `cannot start: ${error instanceof Error ? error.message : String(error)}`,
		};
	}
};
