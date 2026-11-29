<script lang="ts">
	import { MenuRow } from "../primitives";
	import type { PasteRow } from "../../chrome/paste-rows";
	import type { PasteChoice } from "../../chrome/paste-url";

	type Props = {
		rows: PasteRow[];
		active: PasteChoice | null;
		prefix: string;
		onhover: (id: PasteChoice) => void;
		onpick: (id: PasteChoice) => void;
	};
	const { rows, active, prefix, onhover, onpick }: Props = $props();
</script>

<div
	id="{prefix}-heading"
	class="px-2 pt-1 pb-0.5 text-chrome-xs font-medium text-muted-foreground"
>
	Paste as
</div>
<div
	id="{prefix}-list"
	role="listbox"
	aria-labelledby="{prefix}-heading"
	data-postkit-paste-list=""
	class="flex flex-col"
>
	{#each rows as row (row.id)}
		{@const id = `${prefix}-${row.id}`}
		<div
			{id}
			role="option"
			tabindex="-1"
			aria-selected={active === row.id}
			aria-checked={row.id === "link"}
			aria-label={row.label}
			aria-describedby="{id}-description"
			data-slot="paste-row"
			data-value={row.id}
			data-selected={active === row.id || undefined}
			class="flex h-11 cursor-default items-center rounded-md px-2 py-1 outline-hidden select-none data-selected:bg-accent data-selected:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0"
			onpointermove={() => active === row.id || onhover(row.id)}
			onmousedown={(event) => event.preventDefault()}
			onclick={() => onpick(row.id)}
			onkeydown={() => undefined}
		>
			<span aria-hidden="true" class="flex min-w-0 flex-1">
				<MenuRow
					icon={row.icon}
					label={row.label}
					description={row.description}
					indicator={row.id === "link" ? "check" : "reserve"}
				/>
			</span>
			<span id="{id}-description" class="sr-only">{row.description}</span>
		</div>
	{/each}
</div>
