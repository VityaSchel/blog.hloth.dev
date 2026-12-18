<script lang="ts">
	import { untrack } from "svelte";
	import { framePlayer } from "../src/ui/inspector/fields/frame-player.svelte";

	type Player = ReturnType<typeof framePlayer>;
	const { onplayer }: { onplayer: (player: Player) => void } = $props();
	const player = framePlayer();
	untrack(() => onplayer(player));
</script>
