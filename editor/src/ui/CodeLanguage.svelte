<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import * as Select from "../lib/components/ui/select/index.js";

	type Props = { view: EditorView; pos: number; version: number };
	const { view, pos, version }: Props = $props();

	const PLAIN = "plain text";
	const LANGUAGES = [
		"ts",
		"typescript",
		"js",
		"javascript",
		"tsx",
		"jsx",
		"svelte",
		"astro",
		"html",
		"css",
		"json",
		"bash",
		"sh",
		"python",
		"rust",
		"go",
		"sql",
		"yaml",
		"toml",
		"md",
		"markdown",
		"mdx",
		"diff",
		"text",
		"txt",
	];

	const current = $derived(
		(void version, String(view.state.doc.nodeAt(pos)?.attrs.lang ?? "")),
	);
	const options = $derived([
		PLAIN,
		...(current && !LANGUAGES.includes(current) ? [current] : []),
		...LANGUAGES,
	]);

	const apply = (picked: string) => {
		const next = picked === PLAIN ? null : picked;
		const node = view.state.doc.nodeAt(pos);
		if (node && next !== (node.attrs.lang || null))
			view.dispatch(
				view.state.tr.setNodeMarkup(pos, undefined, {
					...node.attrs,
					lang: next,
				}),
			);
		view.focus();
	};
</script>

<Select.Root type="single" value={current || PLAIN} onValueChange={apply}>
	<Select.Trigger
		size="sm"
		aria-label="Code block language"
		class="postkit-code-lang"
	>
		{current || PLAIN}
	</Select.Trigger>
	<Select.Content class="max-h-72" sideOffset={6}>
		{#each options as lang (lang)}
			<Select.Item value={lang} label={lang} />
		{/each}
	</Select.Content>
</Select.Root>
