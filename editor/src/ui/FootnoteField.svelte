<script lang="ts">
	import type { EditorView } from "prosemirror-view";
	import { untrack } from "svelte";
	import { Textarea } from "../lib/components/ui/textarea/index.js";
	import { footnoteOrdinal, footnoteText, setFootnoteText } from "../footnotes";

	type Props = { view: EditorView; identifier: string };
	const { view, identifier }: Props = $props();

	const initial = untrack(() => footnoteText(view.state.doc, identifier));
	const ordinal = $derived(footnoteOrdinal(view.state.doc, identifier));

	const update = (text: string) =>
		setFootnoteText(identifier, text)(view.state, view.dispatch);
</script>

<label class="postkit-field" for="postkit-field-footnote">
	<span class="postkit-field-label">Footnote {ordinal || identifier}</span>
	<Textarea
		id="postkit-field-footnote"
		aria-label="Footnote text"
		rows={3}
		class="resize-none"
		value={initial}
		oninput={(event) => update(event.currentTarget.value)}
	/>
</label>
