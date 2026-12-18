import { Node } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { schema } from "./mdx-doc/schema";
import { createSaveLog } from "./save/log.svelte";
import { createIndicator } from "./save/indicator.svelte";
import { createFrontmatterSaver } from "./save/frontmatter.svelte";
import { adoptDoc } from "./save/adopt";
import { createWatcher, fetchDocument } from "./sync.svelte";
import type { DocumentResult } from "./api";
import { RenderQueue } from "./render/queue";
import { PreviewStore } from "./previews/store";

type Options = {
	slug: string;
	version: number;
	frontmatter: string;
	view: () => EditorView | undefined;
};

export const createEditorSession = (options: Options) => {
	const watcher = createWatcher(options.slug);
	const queue = new RenderQueue(options.slug);
	const previews = new PreviewStore();
	const frontmatter = createFrontmatterSaver(options.slug, options.frontmatter);

	const adopt = (change: DocumentResult) => {
		const view = options.view();
		if (!view) return;
		const tr = adoptDoc(view.state, Node.fromJSON(schema, change.doc));
		if (tr) view.dispatch(tr);
		frontmatter.seed(change.frontmatter ?? "");
		log.reset(change);
		watcher.clear();
	};

	const log = createSaveLog({
		slug: options.slug,
		version: options.version,
		onConflict: () =>
			void fetchDocument(options.slug).then(
				(latest) => {
					if (log.state.dirty) watcher.state.external = latest;
					else adopt(latest);
				},
				() => (log.state.value = "error"),
			),
	});

	const keepMine = (change: DocumentResult) => {
		const view = options.view();
		if (!view) return;
		log.replaceWith(
			{
				version: change.version,
				doc: Node.fromJSON(schema, change.doc),
			},
			view.state.doc,
		);
		watcher.clear();
	};

	const indicator = createIndicator(
		() => log.state.value,
		() => (frontmatter.state.failed ? "Couldn't save the header" : null),
	);

	return {
		watcher,
		queue,
		previews,
		frontmatter,
		log,
		indicator,
		adopt,
		keepMine,
	};
};
