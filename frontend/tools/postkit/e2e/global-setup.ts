import type { FullConfig } from "@playwright/test";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { probeTool } from "../media/toolchain";
import { hdrPairStatus } from "../media/hdr/pair";
import {
	contentVerdict,
	realContentGuard,
	rootSlugs,
} from "./helpers/content-fingerprint";
import { assertDisk, workerGuard } from "./helpers/resources";
import { clearLocks } from "./helpers/media-lock";
import {
	selectedEngines,
	startServers,
	stopServers,
	warmUp,
} from "./helpers/setup-servers";
import { writePageSnapshot } from "./helpers/page-snapshot";
import { basePort, baseRoot, frontendRoot } from "./helpers/paths";
import {
	originalsError,
	originalsWrites,
	snapshotOriginals,
} from "./helpers/originals-guard";

const selectedProjects = () =>
	(process.env.E2E_PROJECTS ?? "").split(",").filter(Boolean);

const describeWorkers = (config: FullConfig) => {
	const disk = assertDisk();
	const { available, load, allowed } = workerGuard();
	const asked = process.env.E2E_REQUESTED_WORKERS;
	const applied = config.workers;
	const ceiling = Number(process.env.E2E_GUARD_WORKERS ?? allowed);
	if (!process.env.E2E_APPLIED_WORKERS && applied > allowed)
		console.warn(
			`[e2e] ${applied} workers without the e2e wrapper: the resource guard allows ${allowed}; run through \`bun run e2e\` so the guard is the ceiling`,
		);
	const request = asked && Number(asked) !== applied ? `, asked ${asked}` : "";
	return `workers ${applied} (guard ${ceiling}${request}) · ${available.toFixed(1)} GB available · load ${load.toFixed(1)} · disk ${disk.toFixed(1)} GB`;
};

const probeToolchain = async () => {
	const statuses = await Promise.all([
		probeTool("avifenc"),
		probeTool("avifgainmaputil"),
		hdrPairStatus(),
	]);
	const broken = statuses.filter((status) => !status.ok);
	if (broken.length)
		throw new Error(
			`[e2e] media toolchain unusable, image uploads would fail:\n${broken
				.map(({ tool, detail }) => `${tool}: ${detail}`)
				.join("\n")}`,
		);
};

export default async function globalSetup(config: FullConfig) {
	const started = Date.now();
	const workers = describeWorkers(config);
	await probeToolchain();
	await mkdir(baseRoot, { recursive: true });
	await clearLocks();
	await realContentGuard.record();
	const originals = snapshotOriginals();
	const servers = await startServers(config.workers);
	const ports = servers.map((server) => server.port);
	const roots = servers.map((server) => server.root);
	const setupSlugs = await rootSlugs(roots);
	try {
		await warmUp(config, ports);
		await writePageSnapshot(ports[0]);
	} catch (error) {
		await stopServers(servers);
		throw error;
	}
	const projects = selectedProjects().join(", ") || "all";
	console.log(
		`[e2e] ${workers} · ${servers.length} server(s) ${servers.map((server) => `${server.port} ${server.root}`).join(", ")} · projects ${projects} · ${selectedEngines().join(" + ")} · ready in ${Date.now() - started}ms`,
	);
	return async () => {
		await stopServers(servers);
		for (const shots of [
			path.join(
				frontendRoot,
				"test-results",
				String(basePort()),
				"convert-shots",
			),
			path.join(frontendRoot, "test-results/convert-shots"),
		])
			await rm(shots, { recursive: true, force: true });
		const { info, error } = contentVerdict(
			await realContentGuard.changes([
				...setupSlugs,
				...(await rootSlugs(roots)),
			]),
		);
		if (info) console.log(info);
		if (error) throw new Error(error);
		const written = originalsWrites(originals);
		if (!written.length) return;
		if (process.env.E2E_GATE === "1") throw new Error(originalsError(written));
		console.warn(`[e2e] ${originalsError(written)}`);
	};
}
