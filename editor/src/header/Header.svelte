<script lang="ts">
	import { onMount } from "svelte";
	import type { RenderQueue } from "../render/queue";
	import { frontmatterDate, headerFields, type HeaderKey } from "./fields";
	import { setFrontmatterField } from "../mdx-doc/frontmatter";
	import TitleEditor from "./TitleEditor.svelte";
	import CategoryBadge from "./CategoryBadge.svelte";
	import ReadTimeField from "./ReadTimeField.svelte";
	import BannerField from "./BannerField.svelte";
	import ExcerptCard from "./ExcerptCard.svelte";
	import DateField from "./DateField.svelte";

	type Props = {
		raw: string;
		slug: string;
		queue: RenderQueue;
		onchange: (raw: string) => void;
	};
	const { raw, slug, queue, onchange }: Props = $props();

	const fields = $derived(headerFields(raw));
	let bannerTick = $state(0);
	const thumbnail = $derived.by(() => {
		void raw;
		void mounted;
		void bannerTick;
		const image = document.querySelector<HTMLImageElement>(
			'[data-postkit="banner"] img',
		);
		return image?.currentSrc || image?.src || undefined;
	});

	$effect(() => {
		if (!mounted) return;
		const bump = () => (bannerTick += 1);
		const banner = document.querySelector('[data-postkit="banner"]');
		banner?.addEventListener("load", bump, true);
		return () => banner?.removeEventListener("load", bump, true);
	});
	const commit = (
		entries: Partial<Record<HeaderKey, string | number | undefined>>,
	) =>
		onchange(
			Object.entries(entries).reduce(
				(next, [key, value]) => setFrontmatterField(next, key, value),
				raw,
			),
		);

	const slots: Record<string, HTMLElement | undefined> = $state({});
	let bannerHtml = $state("");
	let mounted = $state(false);

	onMount(() => {
		for (const [name, element] of Object.entries(slots)) {
			const placeholder = document.querySelector<HTMLElement>(
				`[data-postkit="${name}"]`,
			);
			if (!placeholder || !element) continue;
			if (name === "banner") bannerHtml = placeholder.innerHTML;
			placeholder.replaceChildren(element);
		}
		mounted = true;
	});
</script>

<div style="display: contents" bind:this={slots.category}>
	<CategoryBadge
		category={fields.category}
		onchange={(category) => commit({ category })}
	/>
</div>
<div style="display: contents" bind:this={slots.readTime}>
	<ReadTimeField
		value={fields.readTime}
		onchange={(value) => commit({ readTime: value })}
	/>
</div>
<div style="display: contents" bind:this={slots.title}>
	<TitleEditor
		title={fields.title ?? ""}
		onchange={(title) => commit({ title })}
	/>
</div>
<div style="display: contents" bind:this={slots.banner}>
	{#if mounted}
		<BannerField
			{slug}
			{queue}
			file={fields.banner}
			alt={fields.bannerAlt}
			initialHtml={bannerHtml}
			onchange={commit}
		/>
	{/if}
</div>
<div class="postkit-excerpt-wrap" bind:this={slots.excerpt}>
	<ExcerptCard
		title={fields.title}
		excerpt={fields.excerpt}
		{thumbnail}
		onchange={(excerpt) => commit({ excerpt })}
	/>
</div>
<div style="display: contents" bind:this={slots.dates}>
	<div
		class="flex w-full flex-col justify-between gap-2 md:flex-row
			md:items-center"
	>
		<DateField
			label="Published at:"
			value={fields.createdAt}
			onchange={(iso) => commit({ createdAt: frontmatterDate(iso) })}
		/>
		<DateField
			label="Updated at:"
			value={fields.updatedAt}
			optional
			onchange={(iso) => commit({ updatedAt: frontmatterDate(iso) })}
		/>
	</div>
</div>
