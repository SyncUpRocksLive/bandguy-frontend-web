<script lang="ts">
	import { syncStore } from '@/Stores/SyncStore.svelte';
	import { msToHMS } from '@shared/display/DisplayHelpers'
</script>

<div class="song-status">
	[ {msToHMS($syncStore.playbackTimeMilliseconds) } :
	{$syncStore.currentSong ? msToHMS($syncStore.currentSong.durationMilliseconds) : '--:--' } ] {$syncStore.currentSong?.name ?? '--'}
</div>

<style>
	.song-status {
		overflow-wrap: anywhere;
		color: var(--sg-text-strong);
		font-size: 0.85rem;
		line-height: 1.3;
	}
</style>

