<script lang="ts">
	import * as Field from "../../../lib/components/ui/field/index.js";

	type Props = {
		id: string;
		error: string | null;
		description?: string;
		warning?: string;
	};
	const { id, error, description, warning }: Props = $props();
</script>

{#if error}
	<Field.Error {id} class="text-chrome-xs" data-field-note="error">
		{error}
	</Field.Error>
{:else if warning}
	<Field.Description
		{id}
		class="text-chrome-xs text-postkit-warning"
		data-field-note="warning"
	>
		{warning}
	</Field.Description>
{:else if description}
	<Field.Description
		{id}
		class="text-chrome-xs text-muted-foreground"
		data-field-note="description"
	>
		{description}
	</Field.Description>
{/if}
