import { afterEach } from "bun:test";
import { plugin } from "bun";
import { readFileSync } from "node:fs";
import { compileModule } from "svelte/compiler";
import { EditorState } from "prosemirror-state";
import { history, undo, undoDepth } from "prosemirror-history";
import type { EditorView } from "prosemirror-view";
import { withAttribute, jsxAttributes } from "../src/mdx-doc/attributes";
import { commitAttributes } from "../src/chrome/mark-anchor";
import { figureDoc, paragraph } from "./doc-fixture";

const typescript = new Bun.Transpiler({ loader: "ts" });

plugin({
	name: "field-runes",
	setup(build) {
		build.onLoad(
			{ filter: /[\\/]inspector[\\/]fields[\\/][\w-]+\.svelte\.ts$/ },
			({ path: filename }) => ({
				contents: compileModule(
					typescript.transformSync(readFileSync(filename, "utf8")),
					{ filename, generate: "client" },
				).js.code,
				loader: "js",
			}),
		);
	},
});

export const IMAGE = 5;

export const fakeClock = () => {
	let now = 0;
	let next = 0;
	const timers = new Map<number, { at: number; run: () => void }>();
	const advance = (ms: number) => {
		const until = now + ms;
		for (;;) {
			const due = [...timers.entries()]
				.filter(([, timer]) => timer.at <= until)
				.sort(([, a], [, b]) => a.at - b.at)[0];
			if (!due) break;
			timers.delete(due[0]);
			now = due[1].at;
			due[1].run();
		}
		now = until;
	};
	return {
		clock: {
			set: (run: () => void, ms: number) => {
				next += 1;
				timers.set(next, { at: now + ms, run });
				return next;
			},
			clear: (handle: unknown) => void timers.delete(handle as number),
		},
		advance,
		pending: () => timers.size,
	};
};

export const historyHost = () => {
	const host = {
		state: EditorState.create({ doc: figureDoc(), plugins: [history()] }),
		dispatched: 0,
		dispatch(tr: Parameters<EditorView["dispatch"]>[0]) {
			if (tr.docChanged) host.dispatched += 1;
			host.state = host.state.apply(tr);
		},
	};
	return host;
};

export type Host = ReturnType<typeof historyHost>;

export const readAlt = (host: Host) => {
	const attribute = jsxAttributes(host.state.doc.nodeAt(IMAGE)!).find(
		(entry) => entry.kind !== "spread" && entry.name === "alt",
	);
	return attribute && "value" in attribute ? attribute.value : "";
};

export const writeAlt = (
	target: Pick<EditorView, "state" | "dispatch">,
	value: string,
) =>
	commitAttributes(
		target as EditorView,
		{ pos: IMAGE },
		withAttribute(jsxAttributes(target.state.doc.nodeAt(IMAGE)!), "alt", {
			kind: "string",
			value,
		}),
	);

export const typeBelow = (host: Host, text: string) => {
	const end = host.state.doc.content.size;
	host.dispatch(host.state.tr.insert(end, paragraph(text)));
};

export const draftModule = await import(
	"../src/ui/inspector/fields/field-draft.svelte"
);

type Options = Partial<Parameters<typeof draftModule.createFieldDraft>[0]>;

const made: ReturnType<typeof draftModule.createFieldDraft>[] = [];
afterEach(() => {
	for (const draft of made.splice(0)) draft.dispose();
});

export const setup = (options: Options = {}) => {
	const host = historyHost();
	const time = fakeClock();
	const written: string[] = [];
	const draft = draftModule.createFieldDraft({
		read: () => readAlt(host),
		commit: (value, target) => writeAlt(target ?? host, value),
		history: () => host,
		write: (value) => written.push(value),
		clock: time.clock,
		...options,
	});
	made.push(draft);
	return { host, time, draft, written, depth: undoDepth(host.state) };
};

export const undoAll = (host: Host) =>
	undo(host.state, host.dispatch.bind(host));
