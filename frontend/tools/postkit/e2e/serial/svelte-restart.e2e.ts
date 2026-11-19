import { expect, test } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { e2eFrontend, e2ePort } from "../helpers/paths";
import { realSlug } from "../helpers/real-post";

test.describe.configure({ mode: "serial", timeout: 300_000 });

const SCOPED = /(s-[\w-]{12}|svelte-[a-z0-9]+)/;
const base = () => `http://127.0.0.1:${e2ePort()}`;
const CONFIG = () => path.join(e2eFrontend, "astro.config.mjs");

const EMBED = {
	key: "embed",
	name: "Embed",
	attributes: [
		{ kind: "string", name: "url", value: "https://example.org" },
		{ kind: "string", name: "service", value: "Example" },
	],
};

const renderedHash = async () => {
	const response = await fetch(`${base()}/_editor/render`, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ slug: realSlug, items: [EMBED] }),
	});
	const { results } = await response.json();
	return String(results.embed.html).match(
		new RegExp(`class="load-button ${SCOPED.source}"`),
	)?.[1];
};

const styledHash = async () => {
	const response = await fetch(
		`${base()}/src/components/ui/IsolatedIframe.svelte?svelte&type=style&lang.css`,
	);
	return (await response.text()).match(
		new RegExp(`\\.load-button\\.${SCOPED.source}`),
	)?.[1];
};

const hmrClosed = () =>
	new Promise<() => Promise<void>>((resolve, reject) => {
		const socket = new WebSocket(`ws://127.0.0.1:${e2ePort()}/`, "vite-hmr");
		const closed = new Promise<void>((done) =>
			socket.addEventListener("close", () => done()),
		);
		socket.addEventListener("open", () => resolve(() => closed));
		socket.addEventListener("error", () => reject(new Error("no HMR socket")));
	});

test("an in-process dev server restart keeps rendered Svelte markup and its styles on one scope class", async () => {
	expect(await renderedHash()).toBe(await styledHash());
	const restarted = await hmrClosed();
	await writeFile(CONFIG(), await readFile(CONFIG(), "utf8"));
	await restarted();
	await expect
		.poll(() => renderedHash().catch(() => undefined), {
			timeout: 120_000,
			intervals: [2_000],
		})
		.toMatch(SCOPED);
	const rendered = await renderedHash();
	expect(rendered).toBe(await styledHash());
	expect(rendered).toMatch(/^s-/);
});
