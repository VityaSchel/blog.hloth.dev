// The site build has no network access, so it reads embed and link previews only from <content>/previews.
import { mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { resolveEmbed } from "../src/lib/embed/services";
import { previewFetcher } from "../src/lib/embed/preview-fetch";

const args = process.argv.slice(2);
const refresh = args.includes("--refresh");
const content = path.resolve(
	args.find((arg) => !arg.startsWith("--")) ??
		path.join(import.meta.dir, "../src/content"),
);
const out = path.join(content, "previews");
const jobs = previewFetcher(out);

const postFiles = async (directory: string): Promise<string[]> => {
	const entries = await readdir(directory, {
		withFileTypes: true,
		recursive: true,
	}).catch(() => []);
	return entries
		.filter((entry) => entry.isFile() && /\.mdx?$/.test(entry.name))
		.map((entry) => path.join(entry.parentPath, entry.name));
};

const attribute = (tag: string, name: string) =>
	new RegExp(`\\b${name}="([^"]+)"`).exec(tag)?.[1];

const tags = (source: string, name: string) =>
	source.match(new RegExp(`<${name}\\b[^>]*>`, "g")) ?? [];

const published = await postFiles(path.join(content, "blog"));
const drafts = await postFiles(path.join(content, "drafts"));
const wanted = new Map<
	string,
	{ run: () => Promise<void>; draftOnly: boolean }
>();
const problems: string[] = [];
for (const file of [...published, ...drafts]) {
	const draft = drafts.includes(file);
	const want = ({ name, run }: { name: string; run: () => Promise<void> }) =>
		wanted.set(name, {
			run,
			draftOnly: draft && (wanted.get(name)?.draftOnly ?? true),
		});
	const source = await readFile(file, "utf8");
	for (const tag of tags(source, "Embed")) {
		const url = attribute(tag, "url");
		if (!url) continue;
		try {
			const embed = resolveEmbed(url, attribute(tag, "service"), 16 / 9);
			if (!embed.preview) continue;
			want(jobs.embed(embed.preview, url, embed.link));
		} catch (error) {
			problems.push(
				`${path.relative(content, file)}: ${url}: ${(error as Error).message}`,
			);
		}
	}
	for (const tag of tags(source, "RichLink")) {
		const url = attribute(tag, "url");
		if (url) want(jobs.link(url));
	}
}

await mkdir(out, { recursive: true });
let fetched = 0;
let present = 0;
const failed: string[] = [];
const draftFailed: string[] = [];
for (const [name, { run, draftOnly }] of wanted) {
	if (!refresh && (await Bun.file(path.join(out, name)).exists())) {
		present++;
		continue;
	}
	try {
		await run();
		fetched++;
		console.log(`fetched ${name}`);
	} catch (error) {
		(draftOnly ? draftFailed : failed).push(
			`${name}: ${(error as Error).message}`,
		);
	}
}
const unused = (await readdir(out)).filter(
	(file) => file.endsWith(".json") && !wanted.has(file),
);
console.log(
	`previews in ${out}: ${wanted.size} needed by ${published.length} posts and ${drafts.length} drafts, ${present} present, ${fetched} fetched, ${failed.length + draftFailed.length} failed`,
);
if (unused.length > 0) console.log(`not used by any post: ${unused.join(" ")}`);
for (const line of problems) console.error(`UNRESOLVED ${line}`);
for (const line of draftFailed)
	console.warn(
		`FAILED for a draft only (its dev page fails until fetched): ${line}`,
	);
for (const line of failed) console.error(`FAILED ${line}`);
process.exit(failed.length > 0 || problems.length > 0 ? 1 : 0);
