import path from "node:path";
import { contentRoot } from "./corpus";
import { doctor, ingest, quarantineRoot, verify } from "./media";
import { generateManifest } from "./manifest/generate";

const usage = `postkit <command>

  add <files...> --post <slug>   convert media into a post directory
  verify <files...>              report recoverable metadata
  doctor                         check the media toolchain
  manifest                       regenerate the emoji manifest
`;

const flagValue = (argv: string[], name: string): string | undefined => {
	const index = argv.indexOf(name);
	return index === -1 ? undefined : argv[index + 1];
};

const postDirectoryOf = (slug: string): string =>
	path.join(contentRoot, slug.includes("/") ? slug : `drafts/${slug}`);

const add = async (argv: string[]) => {
	const slug = flagValue(argv, "--post");
	if (!slug) throw new Error("postkit add requires --post <slug>");
	const files = argv.filter(
		(entry, index) => !entry.startsWith("--") && argv[index - 1] !== "--post",
	);
	if (!files.length) throw new Error("postkit add requires at least one file");
	const directory = postDirectoryOf(slug);
	const snippets: string[] = [];
	for (const file of files) {
		const result = await ingest(path.resolve(file), directory);
		console.log(
			`${path.basename(file)} -> ${result.outputs.map((output) => path.basename(output)).join(", ")}`,
		);
		snippets.push(result.snippet);
	}
	const snippet = snippets.join("\n\n");
	console.log(`\n${snippet}`);
	Bun.spawn(["pbcopy"], { stdin: Buffer.from(snippet) });
	console.log(`\noriginals moved to ${quarantineRoot}`);
};

const report = async (files: string[]) => {
	for (const file of files) {
		const result = await verify(path.resolve(file));
		console.log(
			`${result.clean ? "clean" : "LEAKS"}  ${path.basename(file)}${result.findings
				.map((finding) => `\n    ${finding.tag} = ${finding.value}`)
				.join("")}`,
		);
	}
};

const [command, ...argv] = Bun.argv.slice(2);
switch (command) {
	case "add":
		await add(argv);
		break;
	case "verify":
		await report(argv);
		break;
	case "manifest": {
		const { target, count } = await generateManifest(process.cwd());
		console.log(`wrote ${count} emoji to ${target}`);
		break;
	}
	case "doctor":
		for (const { tool, path: found, ok, detail } of await doctor())
			console.log(
				`${ok ? "ok     " : found ? "BROKEN " : "MISSING"} ${tool}  ${found ?? ""}\n    ${detail.replaceAll("\n", "\n    ")}`,
			);
		break;
	default:
		console.log(usage);
}
