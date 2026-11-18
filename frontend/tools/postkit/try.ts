import { parseArgs } from "node:util";
import { cleanTryRoots } from "./e2e/helpers/try-clean";
import { newTryRoot } from "./e2e/helpers/try-root";
import { startTry } from "./e2e/helpers/try-session";

const { values } = parseArgs({
	options: {
		port: { type: "string" },
		clean: { type: "boolean", default: false },
		quiet: { type: "boolean", default: false },
	},
});

if (values.clean) {
	const { removed, kept, stopped } = await cleanTryRoots();
	for (const root of stopped)
		console.log(`stopped the server left running by ${root}`);
	for (const root of removed) console.log(`removed ${root}`);
	for (const root of kept) console.log(`kept ${root} (a running try session)`);
	if (!removed.length) console.log("no old try roots to remove");
	process.exit(0);
}

const fail = (error: unknown): never => {
	console.error(error instanceof Error ? error.message : String(error));
	process.exit(1);
};

const port = values.port === undefined ? undefined : Number(values.port);
const root = newTryRoot();
const startup = new AbortController();
console.log("postkit:try: copying the project and the fixture posts…");
const starting = startTry({
	port,
	root,
	echo: !values.quiet,
	signal: startup.signal,
});

let stopping = false;
const shutdown = async (signal: NodeJS.Signals) => {
	if (stopping) return;
	stopping = true;
	startup.abort(signal);
	const running = await starting.catch(() => undefined);
	await running?.stop();
	console.log(`\nstopped; the copy stays at ${root}`);
	process.exit(0);
};
process.stdout.on("error", () => undefined);
process.stderr.on("error", () => undefined);
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const)
	process.on(signal, shutdown);

const session = await starting.catch((error) =>
	stopping ? undefined : fail(error),
);
if (session && !stopping)
	console.log(`
Postkit try session (nothing here touches src/content)

  Editor (real post copy)  ${session.editorUrl}
  Gallery                  ${session.galleryUrl}
  Other fixture posts      ${session.origin}/editor

  Post on disk             ${session.postFile}
  Upload originals         ${session.originals}
  Server log               ${session.log}

Open the editor URL in Firefox at about 700 px wide. Ctrl-C stops the server
and keeps the copy; \`bun run postkit:try --clean\` deletes old copies.
`);
