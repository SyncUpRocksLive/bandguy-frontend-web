<script lang="ts">
	import TrackCard from './TrackCard.svelte';
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import { MARKER_CUE_TRACK_FORMAT } from '@shared/parsers/tracks/MarkerCueTrack';
	import { isMonitorableTrack } from '@/Stores/MonitorSelection.svelte';

	interface Props {
		tracks?: Track[];
		selectedTrack?: Track | null;
		ispinned?: (trackId: number) => boolean;
		onselect?: (track: Track) => void;
		ontogglepin?: (track: Track) => void;
		ondelete?: (trackId: number) => void;
		onadd?: () => void;
	}

	const { tracks = [], selectedTrack = null, ispinned, onselect, ontogglepin, ondelete, onadd }: Props = $props();
	const orderedTracks = $derived([...tracks].sort((left, right) => {
		const leftIsCue = left.format === MARKER_CUE_TRACK_FORMAT;
		const rightIsCue = right.format === MARKER_CUE_TRACK_FORMAT;
		return leftIsCue === rightIsCue ? 0 : leftIsCue ? -1 : 1;
	}));
</script>

<div class="track-stack">
	<div class="stack-header">
		<h3>Tracks</h3>
		<button class="btn btn-add" title="Add track" onclick={onadd}>
			<span>+</span>
		</button>
	</div>

	<div class="track-list">
		{#if tracks.length === 0}
			<div class="empty-state">
				<p>No tracks yet</p>
				<button class="btn btn-primary" onclick={onadd}>Create First Track</button>
			</div>
		{:else}
			{#each orderedTracks as track (track.id)}
				<TrackCard
					{track}
					isSelected={selectedTrack?.id === track.id}
					isPinned={ispinned?.(track.id) ?? false}
					monitorable={isMonitorableTrack(track)}
					onselect={() => onselect?.(track)}
					ontogglepin={() => ontogglepin?.(track)}
					ondelete={() => ondelete?.(track.id!)}
				/>
			{/each}
		{/if}
	</div>
</div>

<style>
	.track-stack {
		display: flex;
		flex-direction: column;
		width: 20%;
		background-color: var(--ed-bg-sunken);
		border-right: 1px solid var(--ed-border);
		min-width: 250px;
	}

	.stack-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16px;
		border-bottom: 1px solid var(--ed-border);
		background-color: var(--ed-bg);
	}

	.stack-header h3 {
		margin: 0;
		font-size: 16px;
		font-weight: 600;
	}

	.btn-add {
		width: 32px;
		height: 32px;
		padding: 0;
		border: 1px solid var(--ed-accent);
		background-color: var(--ed-accent);
		color: var(--ed-on-color);
		border-radius: 4px;
		cursor: pointer;
		font-size: 18px;
		line-height: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		transition: background-color 0.2s;
	}

	.btn-add:hover {
		background-color: var(--ed-accent-hover);
	}

	.track-list {
		flex: 1;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 0;
	}

	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		padding: 32px 16px;
		color: var(--ed-text-faint);
		text-align: center;
	}

	.empty-state p {
		margin: 0 0 16px 0;
		font-size: 14px;
	}

	.btn-primary {
		padding: 8px 16px;
		background-color: var(--ed-accent);
		color: var(--ed-on-color);
		border: none;
		border-radius: 4px;
		cursor: pointer;
		font-size: 14px;
	}

	.btn-primary:hover {
		background-color: var(--ed-accent-hover);
	}
</style>
