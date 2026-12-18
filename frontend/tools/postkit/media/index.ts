import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { homedir, tmpdir } from "node:os";
import { probe } from "./probe";
import { plan, defaultSettings, type EncodeSettings, type Plan } from "./plan";
import { execute } from "./execute";
import { contentName } from "./naming";
import { snippetFor } from "./snippet";
import { hdrPairStatus } from "./hdr/pair";
import { reportedHeadroom } from "./hdr/headroom";
import { combineSupportsJobs, doctorTools, type ToolStatus } from "./toolchain";
import { stepsOf } from "./run-plan";
import { Rejected, routeOf, type ProgressReport } from "./progress";

export const originalsRoot = (env: NodeJS.ProcessEnv = process.env) =>
	env.POSTKIT_E2E === "1" && env.POSTKIT_E2E_ROOT
		? path.join(env.POSTKIT_E2E_ROOT, "originals")
		: path.join(homedir(), "Library/Application Support/postkit/originals");

export const quarantineRoot = originalsRoot();

type IngestResult = {
	plan: Plan;
	outputs: string[];
	snippet: string;
	headroom?: number;
};

export type IngestOptions = {
	signal?: AbortSignal;
	onProgress?: ProgressReport;
};

export const ingest = async (
	source: string,
	postDirectory: string,
	settings: EncodeSettings = defaultSettings,
	quarantine = quarantineRoot,
	{ signal, onProgress }: IngestOptions = {},
): Promise<IngestResult> => {
	onProgress?.({ phase: "probing" });
	const probed = await probe(source, signal);
	if (probed.decision?.route === "reject")
		throw new Rejected(
			probed.decision.message,
			`postkit: rejected ${path.basename(source)}: exiftool reports ${probed.mimeType}`,
		);
	const extension = probed.kind === "video" ? "webm" : "avif";
	const fileName = await contentName(source, settings, extension);
	const combines =
		probed.hdr !== undefined || probed.streams?.transfer !== undefined;
	const combineJobs = combines && (await combineSupportsJobs());
	const staging = await mkdtemp(path.join(tmpdir(), "postkit-encode-"));
	try {
		const encodePlan = plan(probed, staging, fileName, settings, {
			combineJobs,
		});
		const route = routeOf(encodePlan);
		const steps = stepsOf(encodePlan);
		onProgress?.({
			phase: "converting",
			route,
			done: 0,
			total: steps.length,
			step: steps[0],
		});
		const slug = path.basename(postDirectory);
		const outputs = await execute(encodePlan, source, {
			quarantineDirectory: path.join(quarantine, slug),
			publishDirectory: postDirectory,
			signal,
			onStep: (done, total, step) =>
				onProgress?.(
					done < total
						? { phase: "converting", route, done, total, step }
						: { phase: "finishing" },
				),
		});
		const headroom = await reportedHeadroom(encodePlan, outputs);
		return {
			plan: encodePlan,
			outputs,
			snippet: snippetFor(encodePlan, outputs),
			...(headroom === undefined ? {} : { headroom }),
		};
	} finally {
		await rm(staging, { recursive: true, force: true });
	}
};

export const doctor = async (): Promise<ToolStatus[]> => [
	...(await doctorTools()),
	await hdrPairStatus(),
];

export { verify } from "./verify";
