<script lang="ts">
	import { CommandRow, ariaKeyshortcuts } from "../primitives";
	import { triggerSpeech } from "../primitives/trigger";
	import type { Insertable } from "../../chrome/insertables";

	type Props = {
		item: Insertable;
		id: string;
		active: boolean;
		lines: 1 | 2;
		onhover: (id: string) => void;
		onrun: (item: Insertable) => void;
	};
	const { item, id, active, lines, onhover, onrun }: Props = $props();

	const described = $derived(
		item.trigger
			? `${item.description}, or ${triggerSpeech(item.trigger)}`
			: item.description,
	);
</script>

<div
	{id}
	role="option"
	tabindex="-1"
	aria-selected={active}
	aria-label={item.label}
	aria-describedby="{id}-description"
	aria-keyshortcuts={ariaKeyshortcuts(item.command, { scope: "text" })}
	data-slot="palette-row"
	data-value={item.id}
	data-selected={active || undefined}
	class="flex cursor-default items-center rounded-md px-2 py-1 outline-hidden select-none data-selected:bg-accent data-selected:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 {lines ===
	2
		? 'h-11'
		: 'h-8'}"
	onpointermove={() => active || onhover(item.id)}
	onmousedown={(event) => event.preventDefault()}
	onclick={() => onrun(item)}
	onkeydown={() => undefined}
>
	<span aria-hidden="true" class="flex min-w-0 flex-1">
		<CommandRow
			icon={item.icon}
			label={item.label}
			description={lines === 2 ? item.description : undefined}
			trigger={item.trigger}
			command={item.command}
			scope="text"
		/>
	</span>
	<span id="{id}-description" class="sr-only">{described}</span>
</div>
