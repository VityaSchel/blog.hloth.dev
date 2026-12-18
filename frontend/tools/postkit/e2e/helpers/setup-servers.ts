import type { ChildProcess } from "node:child_process";
import { chromium, firefox, type FullConfig } from "@playwright/test";
import { e2eRoot, selectServer, serverCount } from "./paths";
import {
	fixtureSlug,
	largeSlug,
	resetContent,
	startServer,
	syncRoot,
} from "./server";
import { clearTrash } from "./trash";
import { writeWorkerFixtures, workerFixturesNeeded } from "./worker-slugs";
import { stopListeners } from "./server-restart";

const ENGINES = { chromium, firefox };
type EngineName = keyof typeof ENGINES;

export type RunningServer = {
	port: number;
	root: string;
	process: ChildProcess;
};

export const selectedEngines = (): EngineName[] => {
	const listed = (process.env.E2E_ENGINES ?? "chromium,firefox")
		.split(",")
		.filter((name): name is EngineName => name in ENGINES);
	return listed.length ? listed : ["chromium", "firefox"];
};

const launchOptions = (config: FullConfig, engine: EngineName) =>
	config.projects.find((project) => project.use.browserName === engine)?.use
		.launchOptions ?? {};

export const warmUp = async (
	config: FullConfig,
	ports: number[],
	engines = selectedEngines(),
) => {
	for (const engine of engines) {
		const browser = await ENGINES[engine].launch(launchOptions(config, engine));
		const page = await browser.newPage();
		for (const port of ports)
			for (const slug of [fixtureSlug, largeSlug]) {
				await page.goto(`http://127.0.0.1:${port}/editor/${slug}`, {
					timeout: 120_000,
				});
				await page.waitForFunction(() => Boolean(window.__postkit), null, {
					timeout: 60_000,
				});
				await page.waitForFunction(
					() => window.__postkit!.snapshot().pendingRenders === 0,
					null,
					{ timeout: 60_000 },
				);
			}
		await browser.close();
	}
};

const stopServer = (child: ChildProcess) =>
	new Promise<void>((resolve) => {
		if (child.exitCode !== null || child.signalCode !== null) return resolve();
		child.once("exit", () => resolve());
		child.kill("SIGTERM");
	});

export const stopServers = async (servers: RunningServer[]) => {
	for (const server of servers) {
		await stopServer(server.process);
		await stopListeners(server.port);
	}
};

const settle = async (starting: Promise<RunningServer>[]) => {
	const settled = await Promise.allSettled(starting);
	const servers = settled.flatMap((entry) =>
		entry.status === "fulfilled" ? [entry.value] : [],
	);
	const failed = settled.find((entry) => entry.status === "rejected");
	return { servers, failed: failed?.status === "rejected" && failed };
};

export const startServers = async (workers: number) => {
	const starting: Promise<RunningServer>[] = [];
	try {
		for (let index = 0; index < serverCount(); index += 1) {
			selectServer(index);
			await syncRoot();
			await resetContent();
			if (workerFixturesNeeded()) await writeWorkerFixtures(workers);
			await clearTrash();
			const root = e2eRoot;
			starting.push(startServer().then((server) => ({ ...server, root })));
		}
	} catch (error) {
		await stopServers((await settle(starting)).servers);
		throw error;
	} finally {
		selectServer(0);
	}
	const { servers, failed } = await settle(starting);
	if (failed) {
		await stopServers(servers);
		throw failed.reason;
	}
	return servers;
};
