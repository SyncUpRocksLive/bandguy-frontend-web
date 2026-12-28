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
		onrename?: (track: Track, name: string) => void;
		onadd?: () => void;
	}

	const { tracks = [], selectedTrack = null, ispinned, onselect, ontogglepin, ondelete, onrename, onadd }: Props = $props();
	const orderedTracks = $derived([...tracks].sort((left, right) => {
		const leftIsCue = left.format === MARKER_CUE_TRACK_FORMAT;
		const rightIsCue = right.format === MARKER_CUE_TRACK_FORMAT;
		return leftIsCue === rightIsCue ? 0 : leftIsCue ? -1 : 1;
	}));
</script>

<div class="track-stack">
	<div class="stack-header">
		<h3>Tracks</h3>
		<button class="btn btn-add" title="Add track" aria-label="Add track" onclick={onadd}>
			<svg viewBox="0 0 16 16" aria-hidden="true">
				<path d="M8 3v10M3 8h10" />
			</svg>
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
					onrename={(name) => onrename?.(track, name)}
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
		padding: 12px;
		border-bottom: 1px solid var(--ed-border);
		background-color: var(--ed-bg);
	}

	.stack-header h3 {
		margin: 0;
		font-size: 16px;
		font-weight: 600;
	}

	.btn-add {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		padding: 0;
		border: 1px solid var(--ed-accent);
		background-color: var(--ed-accent);
		color: var(--ed-on-color);
		border-radius: 4px;
		cursor: pointer;
		transition:
			background-color 0.15s,
			transform 0.08s;
	}

	.btn-add svg {
		width: 14px;
		height: 14px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.6;
		stroke-linecap: round;
	}

	.btn-add:hover {
		background-color: var(--ed-accent-hover);
	}

	.btn-add:active {
		transform: scale(0.94);
	}

	.btn-add:focus-visible {
		outline: 2px solid var(--ed-accent);
		outline-offset: 2px;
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
