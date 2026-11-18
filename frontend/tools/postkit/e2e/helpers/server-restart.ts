import { execFileSync } from "node:child_process";
import { e2ePort } from "./paths";
import { startServer } from "./server";

const STOP_TIMEOUT_MS = 30_000;

export const listeners = (port: number) => {
	try {
		return execFileSync("lsof", ["-ti", `tcp:${port}`, "-sTCP:LISTEN"])
			.toString()
			.split(/\s+/)
			.filter(Boolean)
			.map(Number);
	} catch {
		return [];
	}
};

const signal = (pid: number) => {
	try {
		process.kill(pid, "SIGTERM");
	} catch {
		return;
	}
};

export const stopListeners = async (port = e2ePort()) => {
	const started = Date.now();
	for (const pid of listeners(port)) signal(pid);
	while (listeners(port).length) {
		if (Date.now() - started > STOP_TIMEOUT_MS)
			throw new Error(`the server on port ${port} did not stop`);
		await new Promise((resolve) => setTimeout(resolve, 250));
	}
};

export const restartServer = async () => {
	await stopListeners();
	return startServer();
};
