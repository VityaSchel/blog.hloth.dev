// Builds the image cache for one commit on this Mac and packs it for `hloth-build --seed`, so the server build runs warm.
import { $ } from "bun";
import { existsSync } from "node:fs";
import { cp, mkdir, mkdtemp, readdir } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";

const PROJECT = "blog.hloth.dev";
const SEED_TOOL =
	process.env.HLOTH_BUILD_SEED ??
	path.join(
		homedir(),
		"Documents/hloth-server-configs/system/hloth-build/seed/hloth-build-seed",
	);

const usage = () => {
	console.error(
		"Usage: bun run seed-cache <commit> [--cache <existing build cache folder>]",
	);
	process.exit(2);
};

const args = process.argv.slice(2);
const ref = args[0];
const cacheFlag = args.indexOf("--cache");
const givenCache = cacheFlag === -1 ? undefined : args[cacheFlag + 1];
if (!ref || (cacheFlag !== -1 && !givenCache)) usage();

const frontend = path.resolve(import.meta.dir, "..");
const repo = (
	await $`git -C ${frontend} rev-parse --show-toplevel`.text()
).trim();
const commit = (
	await $`git -C ${repo} rev-parse ${`${ref}^{commit}`}`.text()
).trim();
const signingKey = (
	await $`git -C ${repo} config user.signingkey`.text()
).trim();
if (!signingKey) throw new Error("Set git config user.signingkey first");
if (!existsSync(SEED_TOOL))
	throw new Error(
		`hloth-build-seed not found at ${SEED_TOOL}; set HLOTH_BUILD_SEED`,
	);

const onMain =
	await $`git -C ${repo} merge-base --is-ancestor ${commit} origin/main`.nothrow();
if (onMain.exitCode !== 0)
	console.warn(
		`warning: ${commit} is not on origin/main; the server will refuse it`,
	);

const work = await mkdtemp(path.join(tmpdir(), "seed-build-cache-"));
const cache = givenCache
	? path.resolve(givenCache)
	: path.join(work, "build-cache");
const out = path.join(work, "seed");

const build = async () => {
	const tree = path.join(work, "tree");
	await $`git -C ${repo} worktree add --detach ${tree} ${commit}`.quiet();
	try {
		await $`bun install --frozen-lockfile --ignore-scripts`.cwd(tree).quiet();
		const posts = path.join(frontend, "src/content");
		const postsHead = (
			await $`git -C ${posts} rev-parse --short HEAD`.text()
		).trim();
		const postsMain = (
			await $`git -C ${posts} rev-parse --short origin/main`.text()
		).trim();
		if (postsHead !== postsMain)
			console.warn(
				`warning: posts are at ${postsHead}, origin/main is ${postsMain}`,
			);
		await $`cp -c -R ${posts} ${path.join(tree, "frontend/src/content")}`;
		await cp(
			path.join(frontend, ".env.production"),
			path.join(tree, "frontend/.env.production"),
		);
		await mkdir(cache, { recursive: true });
		const started = Date.now();
		await $`bun run --bun --no-install build`
			.cwd(path.join(tree, "frontend"))
			.env({ ...process.env, NODE_ENV: "production", BUILD_CACHE_DIR: cache });
		console.log(`built in ${Math.round((Date.now() - started) / 60000)} min`);
	} finally {
		await $`git -C ${repo} worktree remove --force ${tree}`.quiet().nothrow();
	}
};

if (givenCache) {
	const assets = path.join(cache, "astro/assets");
	if (!existsSync(assets) || (await readdir(assets)).length === 0)
		throw new Error(`${assets} is missing or empty`);
} else {
	await build();
}

await mkdir(out, { recursive: true });
await $`${SEED_TOOL} ${PROJECT} ${commit} ${cache} ${signingKey} ${out}`;
console.log(`seed for ${commit} is in ${out}`);
