<script lang="ts">
	import { untrack } from "svelte";
	import type { EditorView } from "prosemirror-view";
	import ProseField from "./fields/ProseField.svelte";
	import { CODE_NOTE } from "./fields/text-session";
	import type { HistoryHost } from "./fields/field-draft.svelte";
	import { ITEM_CAPTION_FIELD, itemCaption } from "../content/item-caption";

	type Props = {
		view: EditorView;
		version: number;
		pos: number;
		index: number;
		live: () => boolean;
	};
	const { view, version, pos, index, live }: Props = $props();

	const writer = untrack(() => itemCaption(view, pos, index));
	const caption = $derived((void version, writer.read()));
	const commit = (value: string, host?: HistoryHost) => {
		if (live()) writer.commit(value, host);
	};
</script>

<ProseField
	id={ITEM_CAPTION_FIELD}
	label="Caption"
	value={caption.value}
	disabled={caption.code}
	multiline
	description={caption.code ? CODE_NOTE : "Shown over the picture."}
	placeholder="Optional caption"
	history={() => view}
	oncommit={commit}
/>
