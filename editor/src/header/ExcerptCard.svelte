<script lang="ts">
	import { formatTitle } from "blog.hloth.dev-shared/src/title-formatter";
	import { Textarea } from "../lib/components/ui/textarea/index.js";

	type Props = {
		title: string | undefined;
		excerpt: string | undefined;
		thumbnail: string | undefined;
		onchange: (excerpt: string) => void;
	};
	const { title, excerpt, thumbnail, onchange }: Props = $props();
</script>

<div class="postkit-excerpt-card" data-postkit-excerpt>
	<span class="postkit-excerpt-bar"></span>
	<div class="postkit-excerpt-body">
		<span class="postkit-excerpt-site">blog.hloth.dev</span>
		<span class="postkit-excerpt-title">
			{title ? formatTitle(title).title : "Untitled"}
		</span>
		<Textarea
			class="postkit-excerpt"
			aria-label="Excerpt"
			placeholder="Excerpt shown in link previews and post lists"
			rows={1}
			value={excerpt ?? ""}
			onchange={(event) => onchange(event.currentTarget.value.trim())}
			onkeydown={(event) => {
				if (event.key === "Enter") {
					event.preventDefault();
					event.currentTarget.blur();
				}
			}}
		/>
	</div>
	{#if thumbnail}
		<img
			src={thumbnail}
			alt=""
			class="postkit-excerpt-thumb"
			draggable="false"
		/>
	{/if}
</div>
