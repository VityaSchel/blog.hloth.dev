<script lang="ts">
	import * as Popover from "../lib/components/ui/popover/index.js";
	import { Input } from "../lib/components/ui/input/index.js";
	import { Button } from "../lib/components/ui/button/index.js";
	import Minus from "@lucide/svelte/icons/minus";
	import Plus from "@lucide/svelte/icons/plus";

	type Props = {
		value: number | undefined;
		onchange: (value: number | undefined) => void;
	};
	const { value, onchange }: Props = $props();
	const MIN = 1;
	const MAX = 90;

	let open = $state(false);
	let input = $state<HTMLInputElement | null>(null);

	const commit = (raw: string) => {
		const next = Math.round(Number(raw));
		if (next >= MIN && next <= MAX && next !== value) onchange(next);
	};

	const step = (delta: number) => {
		if (!input) return;
		const next = Math.min(
			MAX,
			Math.max(MIN, (Number(input.value) || 0) + delta),
		);
		input.value = String(next);
		commit(input.value);
	};
</script>

<Popover.Root bind:open>
	<Popover.Trigger
		class="postkit-inline-button text-alt font-mono text-sm uppercase"
		aria-label="Edit read time"
	>
		{value ?? "?"} min read
	</Popover.Trigger>
	<Popover.Content
		align="start"
		sideOffset={8}
		collisionPadding={8}
		trapFocus={false}
		role="dialog"
		aria-label="Read time"
		class="w-auto flex-row items-center"
		onOpenAutoFocus={(event) => {
			event.preventDefault();
			input?.focus();
			input?.select();
		}}
	>
		<Input
			bind:ref={input}
			class="w-14 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
			type="number"
			min={MIN}
			max={MAX}
			step="1"
			aria-label="Read time in minutes"
			value={value ?? ""}
			onchange={(event) => commit(event.currentTarget.value)}
			onkeydown={(event) => {
				if (event.key !== "Enter") return;
				commit(event.currentTarget.value);
				open = false;
			}}
		/>
		<Button
			variant="ghost"
			size="icon-sm"
			aria-label="Fewer minutes"
			onclick={() => step(-1)}
		>
			<Minus />
		</Button>
		<Button
			variant="ghost"
			size="icon-sm"
			aria-label="More minutes"
			onclick={() => step(1)}
		>
			<Plus />
		</Button>
		<span class="pr-2 text-sm text-muted-foreground">min read</span>
	</Popover.Content>
</Popover.Root>
