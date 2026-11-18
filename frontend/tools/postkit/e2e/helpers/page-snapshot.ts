import type { BrowserContext } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { baseRoot, contentDirectory } from "./paths";
import { realBaseSlug, realSource } from "./real-post";
import { renderableSource } from "./visual-source";
import { ignoreContentReloads } from "./hmr";
import { settleFrames } from "./editor";
import { hydrateIslands } from "./hydrate";
import { resetPost, syncContent } from "./content-sync";

const SNAPSHOT = path.join(baseRoot, "page-snapshot", "real-post.json");
const VITE_CLIENT = /<script type="module" src="\/@vite\/client"><\/script>/g;

type Snapshot = { path: string; html: string; takenAt: string };

export const snapshotPath = async () => {
	const { dropped } = renderableSource(await realSource());
	return `/${realBaseSlug}${dropped.length ? "-page" : ""}`;
};

const fetchRoute = async (port: number, route: string) => {
	let response = await fetch(`http://127.0.0.1:${port}${route}`);
	for (let attempt = 0; response.status === 404 && attempt < 2; attempt += 1) {
		await syncContent(route.slice(1));
		response = await fetch(`http://127.0.0.1:${port}${route}`);
	}
	if (!response.ok)
		throw new Error(`[e2e] page snapshot ${route}: HTTP ${response.status}`);
	return response.text();
};

const WARM_ATTEMPTS = 3;

const recompileWithWarmHighlighter = async (port: number, route: string) => {
	const slug = route.slice(1);
	const file = path.join(contentDirectory(slug), "index.mdx");
	for (let attempt = 1; attempt <= WARM_ATTEMPTS; attempt += 1) {
		await fetchRoute(port, route);
		const source = await readFile(file, "utf8");
		const toggled = source.endsWith("\n\n")
			? source.slice(0, -1)
			: `${source}\n`;
		const { retouches } = await resetPost(slug, toggled);
		if (!retouches) return;
	}
	console.warn(
		`[e2e] page snapshot ${route}: the content store resynced on each of ${WARM_ATTEMPTS} warm recompiles; code blocks may render with a cold highlighter`,
	);
};

export const writePageSnapshot = async (port: number) => {
	const route = await snapshotPath();
	await recompileWithWarmHighlighter(port, route);
	const html = (await fetchRoute(port, route)).replace(VITE_CLIENT, "");
	if (!html.includes("article-content"))
		throw new Error(`[e2e] page snapshot ${route} has no article`);
	await mkdir(path.dirname(SNAPSHOT), { recursive: true });
	const snapshot: Snapshot = {
		path: route,
		html,
		takenAt: new Date().toISOString(),
	};
	await writeFile(SNAPSHOT, JSON.stringify(snapshot));
	return snapshot;
};

let cached: Promise<Snapshot> | undefined;
const readSnapshot = () =>
	(cached ??= readFile(SNAPSHOT, "utf8").then(
		(text) => JSON.parse(text) as Snapshot,
		() => {
			throw new Error(
				`[e2e] no page snapshot at ${SNAPSHOT}; global setup writes it when the real-post project runs`,
			);
		},
	));

export const openSnapshot = async (
	context: BrowserContext,
	{ colorScheme = "light" as "light" | "dark", hydrate = true } = {},
) => {
	const snapshot = await readSnapshot();
	const page = await context.newPage();
	await page.route(
		(url) => url.pathname === snapshot.path,
		(route) =>
			route.request().resourceType() === "document"
				? route.fulfill({ contentType: "text/html", body: snapshot.html })
				: route.fallback(),
	);
	await ignoreContentReloads(page);
	await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
	await page.goto(snapshot.path);
	await page.evaluate(() => document.fonts.ready);
	if (hydrate) await hydrateIslands(page);
	await settleFrames(page);
	return page;
};
