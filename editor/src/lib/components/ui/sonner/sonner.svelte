<script lang="ts">
	import {
		Toaster as Sonner,
		type ToasterProps as SonnerProps,
	} from "svelte-sonner";
	import CircleCheckIcon from "@lucide/svelte/icons/circle-check";
	import InfoIcon from "@lucide/svelte/icons/info";
	import Loader2Icon from "@lucide/svelte/icons/loader-circle";
	import OctagonXIcon from "@lucide/svelte/icons/octagon-x";
	import TriangleAlertIcon from "@lucide/svelte/icons/triangle-alert";

	let { ...restProps }: SonnerProps = $props();

	const unpressableHotkey = ["notifications"];
</script>

<Sonner
	theme="system"
	class="toaster group"
	style="--normal-bg: var(--color-popover); --normal-text: var(--postkit-ink); --normal-border: var(--color-border); --border-radius: var(--radius-xl); font-family: var(--font-text);"
	toastOptions={{ classes: { toast: "cn-toast" } }}
	{...restProps}
	containerAriaLabel="Editor"
	hotkey={unpressableHotkey}
>
	{#snippet loadingIcon()}
		<Loader2Icon class="size-4 animate-spin" />
	{/snippet}
	{#snippet successIcon()}
		<CircleCheckIcon class="size-4" />
	{/snippet}
	{#snippet errorIcon()}
		<OctagonXIcon class="size-4" />
	{/snippet}
	{#snippet infoIcon()}
		<InfoIcon class="size-4" />
	{/snippet}
	{#snippet warningIcon()}
		<TriangleAlertIcon class="size-4" />
	{/snippet}
</Sonner>

<style>
	:global(
		[data-sonner-toaster].toaster
			li[data-sonner-toast].cn-toast[data-styled="true"]
	) {
		align-items: flex-start;
		gap: 8px;
		padding: 12px;
		box-shadow: var(--postkit-elevation);
		font-size: 14px;
		line-height: 20px;
	}

	:global(
		[data-sonner-toaster].toaster
			li[data-sonner-toast].cn-toast[data-styled="true"]
			[data-icon]
	) {
		margin-top: 2px;
	}

	:global(
		[data-sonner-toaster].toaster
			li[data-sonner-toast].cn-toast[data-styled="true"]
			:is([data-title], [data-description])
	) {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		overflow: hidden;
		overflow-wrap: anywhere;
	}

	:global(
		[data-sonner-toaster].toaster
			li[data-sonner-toast].cn-toast[data-styled="true"]
			[data-title]
	) {
		-webkit-line-clamp: 2;
		line-clamp: 2;
		font-weight: 500;
		line-height: 20px;
	}

	:global(
		[data-sonner-toaster].toaster
			li[data-sonner-toast].cn-toast[data-styled="true"]
			[data-description]
	) {
		-webkit-line-clamp: 3;
		line-clamp: 3;
		color: var(--muted-foreground);
		font-size: 12px;
		line-height: 16px;
	}
</style>
