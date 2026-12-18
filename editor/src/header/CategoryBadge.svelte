<script lang="ts">
	import {
		CATEGORIES,
		CATEGORIES_IDS,
		type CategoryId,
	} from "blog.hloth.dev-shared/src/categories";
	import * as Select from "../lib/components/ui/select/index.js";

	type Props = {
		category: CategoryId | undefined;
		onchange: (category: CategoryId) => void;
	};
	const { category, onchange }: Props = $props();
</script>

<Select.Root
	type="single"
	value={category ?? ""}
	onValueChange={(next) => onchange(next as CategoryId)}
>
	<Select.Trigger
		aria-label="Category"
		class="postkit-category border-text h-auto w-fit rounded-md border px-3
			py-1.5 font-mono text-xs tracking-wide uppercase {category ? '' : 'opacity-60'}"
	>
		{category ? CATEGORIES[category].name : "Category"}
	</Select.Trigger>
	<Select.Content sideOffset={6}>
		{#each CATEGORIES_IDS as id (id)}
			<Select.Item value={id} label={CATEGORIES[id].name} />
		{/each}
	</Select.Content>
</Select.Root>
