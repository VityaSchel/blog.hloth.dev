<script lang="ts">
	import { onMount } from "svelte";
	import { EditorState } from "prosemirror-state";
	import { EditorView } from "prosemirror-view";
	import { Node } from "prosemirror-model";
	import { schema } from "./mdx-doc/schema";
	import { editorPlugins } from "./setup";
	import { markViews, nodeViews } from "./nodeviews";
	import { createEditorSession } from "./session.svelte";
	import { installLeaveGuard } from "./save/guard";
	import { installUploadLeaveGuard } from "./feedback/upload-leave-guard";
	import { jobStore } from "./media/job-store";
	import { ingestFiles, mediaDrop } from "./media-drop";
	import { installDropGuard } from "./plugins/drop-guard";
	import { DEFER_CHROME, deferredChrome } from "./plugins/after-paint";
	import { joinQuery } from "./plugins/trigger-state";
	import { insertionPoint } from "./chrome/blocks";
	import { exposeDebug } from "./debug";
	import { bindEditorEvents } from "./lifecycle";
	import { flushDrafts } from "./ui/inspector/fields/field-draft.svelte";
	import { installFocusRegions } from "./ui/regions/focus-regions";
	import { installSecondClick } from "./ui/inspector/second-click";
	import { installStrayUndo } from "./stray-undo";
	import Chrome from "./ui/Chrome.svelte";
	import StatusBar from "./ui/StatusBar.svelte";
	import Header from "./header/Header.svelte";
	import { Provider as TooltipProvider } from "./lib/components/ui/tooltip/index.js";
	import EditorToaster from "./ui/feedback/EditorToaster.svelte";
	import ErrorDetailsDialog from "./ui/feedback/ErrorDetailsDialog.svelte";
	import { provideStatus } from "./ui/feedback/status-context";
	import "./styles/app.css";
	import "prosemirror-view/style/prosemirror.css";
	import "prosemirror-gapcursor/style/gapcursor.css";
	import "./styles/editor.css";
	import "./styles/content.css";
	import "./styles/chrome.css";
	import "./styles/panels.css";
	import "./styles/header.css";
	import "./styles/banner.css";

	type Props = {
		slug: string;
		doc: unknown;
		frontmatter: string | null;
		version: number;
	};
	const {
		slug,
		doc,
		frontmatter: initialFrontmatter,
		version: initialVersion,
	}: Props = $props();

	let host = $state<HTMLDivElement>();
	let view = $state<EditorView>();
	let version = $state(0);
	let layout = $state(0);
	let frameWidth = $state(0);
	let focused = $state(false);
	let dragging = $state(false);

	const session = createEditorSession({
		slug,
		version: initialVersion,
		frontmatter: initialFrontmatter ?? "",
		view: () => view,
	});
	const { watcher, queue, previews, frontmatter, log, indicator } = session;
	provideStatus(indicator);

	const flushAll = async () => {
		flushDrafts();
		frontmatter.flush();
		await log.flush();
	};

	const buildState = (source: unknown) =>
		EditorState.create({
			doc: Node.fromJSON(schema, source),
			plugins: [...editorPlugins(previews), mediaDrop(slug)],
		});

	const uploadAfterBlock = (files: File[]) => {
		if (view) ingestFiles(view, slug, files, insertionPoint(view.state));
	};

	const chrome = deferredChrome(
		() => (version += 1),
		() => (layout += 1),
	);

	onMount(() => {
		if (!host) return;
		const instance = new EditorView(host, {
			state: buildState(doc),
			attributes: {
				class: "postkit-content article-content w-full break-words",
			},
			nodeViews: nodeViews(queue, previews),
			markViews: markViews(queue),
			dispatchTransaction(transaction) {
				const { state, transactions } = instance.state.applyTransaction(
					joinQuery(instance.state, transaction),
				);
				instance.updateState(state);
				if (transaction.getMeta(DEFER_CHROME)) chrome.defer();
				else version += 1;
				log.record(transactions, state.doc);
			},
		});
		view = instance;
		const removeLeaveGuard = installLeaveGuard({
			isDirty: () => log.state.dirty || frontmatter.state.pending > 0,
			flush: flushAll,
			beacon: () => {
				flushDrafts();
				log.beacon();
			},
		});
		const removeUploadGuard = installUploadLeaveGuard(
			() => jobStore.list().length > 0,
		);
		const removeDropGuard = installDropGuard(host);
		const removeRegions = installFocusRegions(instance);
		const removeSecondClick = installSecondClick(instance);
		const removeStrayUndo = installStrayUndo(instance);
		const detach = bindEditorEvents(instance.dom, {
			focus: (value) => (focused = value),
			drag: (value) => (dragging = value),
			layout: chrome.layout,
			save: () => void flushAll(),
		});
		exposeDebug(
			instance,
			queue,
			previews,
			log,
			() => frontmatter.state.pending,
			() => version,
		);
		return () => {
			removeLeaveGuard();
			removeUploadGuard();
			removeDropGuard();
			removeRegions();
			removeSecondClick();
			removeStrayUndo();
			detach();
			watcher.close();
			instance.destroy();
		};
	});

	$effect(() => {
		const change = watcher.state.external;
		if (change && !log.state.dirty) session.adopt(change);
	});
</script>

<TooltipProvider delayDuration={400}>
	<div class="postkit-frame" bind:clientWidth={frameWidth}>
		<div class="postkit-host" bind:this={host}></div>
		{#if view}
			<Chrome
				{view}
				{version}
				{layout}
				{focused}
				{dragging}
				{slug}
				{frameWidth}
				onupload={uploadAfterBlock}
			/>
		{/if}
	</div>

	{#if view}
		<Header
			raw={frontmatter.state.raw}
			{slug}
			{queue}
			onchange={frontmatter.set}
		/>
	{/if}

	<StatusBar
		label={indicator.label}
		visible={indicator.visible}
		quiet={indicator.quiet}
		external={Boolean(watcher.state.external && log.state.dirty)}
		onload={() =>
			watcher.state.external && session.adopt(watcher.state.external)}
		onkeep={() =>
			watcher.state.external && session.keepMine(watcher.state.external)}
	/>

	<EditorToaster />
	<ErrorDetailsDialog restore={() => view?.focus()} />
</TooltipProvider>
