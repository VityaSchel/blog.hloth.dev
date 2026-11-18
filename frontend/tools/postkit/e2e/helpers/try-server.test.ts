import { afterAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { listeners } from "./server-restart";
import { pickPort } from "./try-env";
import { launchServer, type LaunchOptions } from "./try-server";

const parent = await mkdtemp(path.join(tmpdir(), "postkit-try-server-"));
afterAll(() => rm(parent, { recursive: true, force: true }));

const fakeServer = (port: number, status: number) =>
	`Bun.serve({ port: ${port}, hostname: "127.0.0.1", fetch: () => new Response("", { status: ${status} }) })`;

const options = async (status: number) => {
	const port = await pickPort();
	const script = `"${process.execPath}" -e '${fakeServer(port, status)}' & wait`;
	return {
		command: "sh",
		args: ["-c", script],
		cwd: parent,
		env: process.env,
		port,
		readyUrl: `http://127.0.0.1:${port}/`,
		log: path.join(parent, `server-${port}.log`),
		timeoutMs: 30_000,
	} satisfies LaunchOptions;
};

const groupAlive = (pid: number) => {
	try {
		process.kill(-pid, 0);
		return true;
	} catch {
		return false;
	}
};

const waitListening = async (port: number) => {
	while (!listeners(port).length)
		await new Promise((resolve) => setTimeout(resolve, 50));
};

describe("launchServer", () => {
	test("an abort while the server listens but is not ready stops its whole group", async () => {
		const base = await options(503);
		const startup = new AbortController();
		let pid = 0;
		const launching = launchServer({
			...base,
			signal: startup.signal,
			onSpawn: (spawned) => {
				pid = spawned;
			},
		});
		await waitListening(base.port);
		expect(groupAlive(pid)).toBe(true);
		startup.abort("SIGINT");
		await expect(launching).rejects.toThrow(/startup interrupted \(SIGINT\)/);
		expect(listeners(base.port)).toEqual([]);
		expect(groupAlive(pid)).toBe(false);
		expect(await pickPort(base.port)).toBe(base.port);
	}, 30_000);

	test("an abort before the spawn starts nothing", async () => {
		const base = await options(200);
		const startup = new AbortController();
		startup.abort("SIGINT");
		let spawned = false;
		await expect(
			launchServer({
				...base,
				signal: startup.signal,
				onSpawn: () => {
					spawned = true;
				},
			}),
		).rejects.toThrow(/startup interrupted/);
		expect(spawned).toBe(false);
	});

	test("a ready server resolves and stop() frees the port", async () => {
		const base = await options(200);
		let pid = 0;
		const server = await launchServer({
			...base,
			onSpawn: (spawned) => {
				pid = spawned;
			},
		});
		expect(server.pid).toBe(pid);
		expect(listeners(base.port).length).toBeGreaterThan(0);
		await server.stop();
		expect(listeners(base.port)).toEqual([]);
		expect(groupAlive(pid)).toBe(false);
	}, 30_000);
});
