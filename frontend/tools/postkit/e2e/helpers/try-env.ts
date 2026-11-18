import { existsSync } from "node:fs";
import { mkdir, symlink } from "node:fs/promises";
import { homedir } from "node:os";
import { createServer } from "node:net";
import path from "node:path";
import { originalsRoot } from "../../media";

export const RESERVED_PORT = 4321;
const FIRST_PORT = 4701;
const LAST_PORT = 4799;
const SUPPORT = "Library/Application Support/postkit";

const inside = (root: string, target: string) =>
	!path.relative(root, target).startsWith("..");

const portFree = (port: number) =>
	new Promise<boolean>((resolve) => {
		const server = createServer();
		server.once("error", () => resolve(false));
		server.listen({ port, host: "127.0.0.1", exclusive: true }, () =>
			server.close(() => resolve(true)),
		);
	});

export const checkPort = (port: number) => {
	if (!Number.isInteger(port) || port < 1024 || port > 65535)
		throw new Error(`postkit:try: ${port} is not a usable port`);
	if (port === RESERVED_PORT)
		throw new Error(
			`postkit:try: port ${RESERVED_PORT} is the author's own dev server; choose another`,
		);
	return port;
};

export const pickPort = async (asked?: number) => {
	if (asked !== undefined) {
		checkPort(asked);
		if (!(await portFree(asked)))
			throw new Error(`postkit:try: port ${asked} is already in use`);
		return asked;
	}
	for (let port = FIRST_PORT; port <= LAST_PORT; port += 1)
		if (await portFree(port)) return port;
	throw new Error(
		`postkit:try: no free port between ${FIRST_PORT} and ${LAST_PORT}`,
	);
};

const redirectHome = async (root: string) => {
	const home = path.join(root, "home");
	const support = path.join(home, SUPPORT);
	await mkdir(support, { recursive: true });
	const binaries = path.join(homedir(), SUPPORT, "bin");
	const link = path.join(support, "bin");
	if (existsSync(binaries) && !existsSync(link))
		await symlink(binaries, link, "dir");
	return home;
};

export const tryEnv = async (root: string, base = process.env) => {
	const env: NodeJS.ProcessEnv = {
		...base,
		POSTKIT_TRY: "1",
		POSTKIT_ORIGINALS_ROOT: path.join(root, "originals"),
	};
	delete env.POSTKIT_E2E;
	delete env.POSTKIT_E2E_ROOT;
	const honored = originalsRoot(env);
	if (inside(root, honored)) return { env, originals: honored };
	env.HOME = await redirectHome(root);
	return { env, originals: path.join(env.HOME, SUPPORT, "originals") };
};
