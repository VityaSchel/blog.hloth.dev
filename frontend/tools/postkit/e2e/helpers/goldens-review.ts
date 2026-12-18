import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
	expectedGoldens,
	galleryPlan,
} from "blog.hloth.dev-editor/src/gallery/registry.ts";
import { GOLDENS, cachedGolden, goldenState, readApproved } from "./goldens";
import { basePort, frontendRoot } from "./paths";

const output = path.join(frontendRoot, "test-results", String(basePort()));
const approved = readApproved();
const only = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));

const walk = (directory: string): string[] =>
	existsSync(directory)
		? readdirSync(directory).flatMap((entry) => {
				const full = path.join(directory, entry);
				return statSync(full).isDirectory() ? walk(full) : [full];
			})
		: [];

const produced = walk(output);
const diffOf = (relative: string) =>
	produced.find((file) =>
		file.endsWith(relative.replace(/\.png$/, "-diff.png")),
	);

const dataUri = (file?: string) =>
	file && existsSync(file)
		? `data:image/png;base64,${readFileSync(file).toString("base64")}`
		: "";

const escape = (text: string) =>
	text.replace(/[&<>]/g, (char) => `&#${char.charCodeAt(0)};`);

const pending = expectedGoldens(galleryPlan())
	.filter(
		(relative) =>
			!only.length || only.some((target) => relative.startsWith(target)),
	)
	.map((relative) => {
		const file = path.join(GOLDENS, relative);
		const previous = approved.files[relative]?.sha256;
		const extension = relative.endsWith(".aria.yml") ? ".aria.yml" : ".png";
		const old = previous ? cachedGolden(previous, extension) : undefined;
		return { relative, file, old, ...goldenState(file, approved) };
	})
	.filter((entry) => entry.state !== "approved");

const cell = (title: string, body: string) =>
	`<figure><figcaption>${title}</figcaption>${body}</figure>`;
const image = (uri: string, role: string) =>
	uri ? `<img data-role="${role}" src="${uri}">` : "<p>none</p>";
const text = (file?: string) =>
	file && existsSync(file)
		? `<pre>${escape(readFileSync(file, "utf8"))}</pre>`
		: "<p>none</p>";

const rows = pending.map((entry) => {
	const aria = entry.relative.endsWith(".aria.yml");
	const body = aria
		? [cell("approved", text(entry.old)), cell("on disk", text(entry.file))]
		: [
				cell("approved", image(dataUri(entry.old), "old")),
				cell("on disk", image(dataUri(entry.file), "new")),
				cell(
					"diff",
					diffOf(entry.relative)
						? image(dataUri(diffOf(entry.relative)), "diff")
						: '<canvas data-role="diff"></canvas>',
				),
			];
	return `<section><h2>${entry.relative} <small>${entry.state}</small></h2><div class="row">${body.join("")}</div></section>`;
});

const script = `for (const row of document.querySelectorAll(".row")) {
	const [old, next] = ["old", "new"].map((role) => row.querySelector('[data-role="' + role + '"]'));
	const canvas = row.querySelector("canvas");
	if (!old || !next || !canvas) continue;
	Promise.all([old.decode(), next.decode()]).then(() => {
		const width = Math.max(old.naturalWidth, next.naturalWidth), height = Math.max(old.naturalHeight, next.naturalHeight);
		const read = (img) => { const c = new OffscreenCanvas(width, height).getContext("2d"); c.drawImage(img, 0, 0); return c.getImageData(0, 0, width, height).data; };
		const a = read(old), b = read(next);
		canvas.width = width; canvas.height = height;
		const ctx = canvas.getContext("2d"), out = ctx.createImageData(width, height);
		for (let i = 0; i < a.length; i += 4) { const same = a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2] && a[i + 3] === b[i + 3]; out.data.set(same ? [a[i], a[i + 1], a[i + 2], 40] : [255, 0, 64, 255], i); }
		ctx.putImageData(out, 0, 0);
	});
}`;

const html = `<!doctype html><meta charset="utf-8"><title>Goldens review</title>
<style>body{font:14px system-ui;margin:16px}section{margin-bottom:32px}.row{display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap}figure{margin:0}img,canvas{max-width:480px;border:1px solid #ccc;background:repeating-conic-gradient(#eee 0 25%,#fff 0 50%) 0 0/16px 16px}pre{max-width:480px;overflow:auto;background:#f6f6f6;padding:8px}small{color:#777}</style>
<h1>${pending.length} unapproved golden file(s)</h1>${rows.join("\n")}<script>${script}</script>`;

await mkdir(output, { recursive: true });
const target = path.join(output, "goldens-review.html");
await writeFile(target, html);
console.log(
	`goldens:review: ${pending.length} unapproved, contact sheet at ${target}`,
);
for (const entry of pending)
	console.log(
		`${entry.state}\t${entry.file}${entry.old && existsSync(entry.old) ? `\tapproved copy ${entry.old}` : ""}${diffOf(entry.relative) ? `\tdiff ${diffOf(entry.relative)}` : ""}`,
	);
