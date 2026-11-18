<script lang="ts">
	import { cn } from "../../lib/utils";
	import { CommandFooter } from "../primitives";

	type Props = { verb?: string; description?: string; rows: number };
	const { verb, description, rows }: Props = $props();

	let box = $state<HTMLElement | null>(null);
	let tight = $state(false);

	const overflows = () => {
		const left = box?.querySelector("[data-slot=command-footer-left]");
		return !!left && left.scrollWidth > left.clientWidth;
	};

	$effect.pre(() => {
		void description;
		tight = false;
	});
	$effect(() => {
		if (description && !tight && overflows()) tight = true;
	});
</script>

{#snippet left()}{description}{/snippet}

<div bind:this={box} class="contents text-chrome-xs">
	<CommandFooter
		{verb}
		left={description === undefined ? undefined : left}
		class={cn(
			"-mx-1 -mb-1",
			(description || rows === 0) && "[&_[data-hint=navigate]]:hidden",
			tight && "[&_[data-hint=close]]:hidden",
			rows === 0 && "[&_[data-hint=choose]]:hidden",
		)}
	/>
</div>
