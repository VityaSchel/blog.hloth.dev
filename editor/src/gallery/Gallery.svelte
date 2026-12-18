<script lang="ts">
	import { tick, type Component } from "svelte";
	import { BitsConfig } from "bits-ui";
	import Editor from "../Editor.svelte";
	import { provideHintDelay } from "../ui/primitives/hint-delay";
	import { Provider as TooltipProvider } from "../lib/components/ui/tooltip/index.js";
	import { createFakeHost } from "./FakeHost";
	import { browserEnv, ready } from "./ready";
	import { applyTheme, installFreeze } from "./freeze";
	import { findStory, galleryPlan, stateNames, type Theme } from "./registry";
	import "../styles/app.css";

	type Props = {
		story?: string;
		slug?: string;
		doc?: unknown;
		frontmatter?: string | null;
	};
	const {
		story: id,
		slug = "drafts/gallery",
		doc,
		frontmatter = null,
	}: Props = $props();

	const params = new URLSearchParams(location.search);
	if (params.get("delay") === "0") provideHintDelay(0);
	if (params.get("freeze") === "1") installFreeze();

	const entry = id ? findStory(id) : undefined;
	const names = entry ? stateNames(entry) : [];
	let current = $state(params.get("state") ?? names[0] ?? "");
	let View = $state<Component<Record<string, unknown>>>();
	let capture = $state<HTMLElement>();
	const host = createFakeHost({
		document: { doc, frontmatter, version: 0, hash: "" },
	});
	host.install();

	const setTheme = async (theme: Theme) => {
		applyTheme(theme);
		await tick();
	};
	setTheme(params.get("theme") === "dark" ? "dark" : "light");

	if (entry?.kind === "view")
		void entry.view().then((module) => {
			View = module.default as Component<Record<string, unknown>>;
		});

	const viewProps = $derived(
		entry?.kind === "view" ? (entry.states[current]?.props ?? {}) : {},
	);

	window.__gallery = {
		story: id ?? null,
		states: names,
		plan: galleryPlan(),
		current: () => current,
		mounted: () =>
			!entry ||
			(entry.kind === "scene" ? Boolean(window.__postkit) : View !== undefined),
		ready: () => ready(browserEnv()),
		setState: async (name: string) => {
			if (!names.includes(name)) throw new Error(`no state ${name}`);
			current = name;
			await tick();
		},
		setTheme,
		media: host.media,
		save: host.save,
		watch: host.watch,
	};
</script>

{#if !entry}
	<main class="mx-auto flex max-w-[680px] flex-col gap-4 py-12">
		<h1 class="text-xl font-semibold">Component gallery</h1>
		{#if id}<p role="alert">No story named {id}.</p>{/if}
		<ul class="flex flex-col gap-2">
			{#each galleryPlan() as planned (planned.id)}
				<li>
					<a href="/_editor/gallery/{planned.id}">{planned.id}</a>
					<span class="text-muted-foreground">
						{planned.kind} · {planned.group} ·
						{#each planned.states as state, index (state.name)}
							{index ? ", " : ""}<a
								href="/_editor/gallery/{planned.id}?state={state.name}&delay=0"
							>
								{state.name}
							</a>
						{/each}
					</span>
				</li>
			{/each}
		</ul>
	</main>
{:else if entry.kind === "scene"}
	<div data-gallery-capture data-gallery-story={entry.id}>
		<Editor {slug} {doc} {frontmatter} version={0} />
	</div>
{:else}
	<TooltipProvider>
		<BitsConfig defaultPortalTo={capture}>
			<div
				class="gallery-stage"
				data-gallery-story={entry.id}
				data-gallery-state={current}
			>
				<div bind:this={capture} data-gallery-capture class="w-fit">
					{#if View}
						{#key current}<View {...viewProps} />{/key}
					{/if}
				</div>
			</div>
		</BitsConfig>
	</TooltipProvider>
{/if}

<style>
	.gallery-stage {
		position: absolute;
		top: 120px;
		left: 120px;
	}
</style>
