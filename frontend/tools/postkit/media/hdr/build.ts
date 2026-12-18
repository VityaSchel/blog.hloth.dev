import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { run } from "../toolchain";

const binaryDirectory = path.join(
	homedir(),
	"Library/Application Support/postkit/bin",
);

const pending = new Map<string, Promise<string>>();

export const sourceDigest = async (source: string) =>
	createHash("sha256")
		.update(await readFile(source))
		.digest("hex");

export const cachedBinaryPath = async (
	source: string,
	directory = binaryDirectory,
) =>
	path.join(
		directory,
		`${path.basename(source, ".swift")}-${await sourceDigest(source)}`,
	);

const compile = async (source: string, target: string) => {
	if (existsSync(target)) return target;
	await mkdir(path.dirname(target), { recursive: true });
	const staging = `${target}.${process.pid}.tmp`;
	const { stderr, code } = await run(["swiftc", "-O", source, "-o", staging]);
	if (code !== 0) {
		await rm(staging, { force: true });
		throw new Error(
			`postkit: swiftc could not build ${path.basename(source)} (exit ${code})\n${stderr.trim()}`,
		);
	}
	await rename(staging, target);
	return target;
};

export const buildSwift = async (
	source: string,
	directory = binaryDirectory,
): Promise<string> => {
	const target = await cachedBinaryPath(source, directory);
	const existing = pending.get(target);
	if (existing) return existing;
	const building = compile(source, target);
	pending.set(target, building);
	building.catch(() => pending.delete(target));
	return building;
};
