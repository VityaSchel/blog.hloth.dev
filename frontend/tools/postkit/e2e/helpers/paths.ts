import { rename, writeFile } from "node:fs/promises";
import { existsSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

export const frontendRoot = path.resolve(here, "../../../..");
export const repoRoot = path.resolve(frontendRoot, "..");
export const baseRoot = path.resolve(
	process.env.POSTKIT_E2E_ROOT ?? path.join(tmpdir(), "postkit-e2e-root"),
);
export const basePort = () => Number(process.env.E2E_PORT ?? 4610);
export const serverCount = () =>
	Math.max(1, Number(process.env.E2E_SERVERS ?? 1));
export const rootFor = (server: number) =>
	server === 0 ? baseRoot : `${baseRoot}-s${server}`;

const workerServer = () => {
	const index = process.env.TEST_PARALLEL_INDEX;
	return index === undefined ? 0 : Number(index) % serverCount();
};

let server = workerServer();
export let e2eRoot = rootFor(server);
export let e2eFrontend = path.join(e2eRoot, "frontend");
export const selectServer = (index: number) => {
	server = index;
	e2eRoot = rootFor(index);
	e2eFrontend = path.join(e2eRoot, "frontend");
};
export const e2ePort = () => basePort() + server;
export const fixturesRoot = path.resolve(here, "../fixtures");
export const realPostFixture = path.join(fixturesRoot, "real-post");
export const galleryDirectory = path.join(frontendRoot, "test-results/gallery");

const canonical = (target: string) =>
	existsSync(target) ? realpathSync.native(target) : target;

if (canonical(baseRoot) === canonical(repoRoot))
	throw new Error("postkit e2e: POSTKIT_E2E_ROOT must not be the repository");

export const scopeSlug = (slug: string, index: number) =>
	slug.replace(/^drafts\//, `drafts/w${index}-`);

export const isolated = () => process.env.E2E_ISOLATE !== "0";

export const workerScoped = (slug: string) => {
	const index = process.env.TEST_PARALLEL_INDEX;
	return isolated() && index !== undefined
		? scopeSlug(slug, Number(index))
		: slug;
};

export const workerDirectory = (name: string) =>
	path.join(e2eRoot, name, `w${process.env.TEST_PARALLEL_INDEX ?? "-setup"}`);

export const contentDirectory = (slug: string) =>
	path.join(e2eFrontend, "src/content", slug);

export const writeAtomic = async (file: string, text: string) => {
	const staging = path.join(
		path.dirname(file),
		`.${path.basename(file)}.${process.pid}.tmp`,
	);
	await writeFile(staging, text);
	await rename(staging, file);
};
