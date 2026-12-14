<script lang="ts">
	import { framePlayer } from "../src/ui/inspector/fields/frame-player.svelte";

	type Player = ReturnType<typeof framePlayer>;
	const { onplayer }: { onplayer: (player: Player) => void } = $props();
	const player = framePlayer();
	onplayer(player);
</script>
