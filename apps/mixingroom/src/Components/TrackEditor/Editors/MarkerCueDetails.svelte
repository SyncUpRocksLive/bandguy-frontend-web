<script lang="ts">
	import { type CueMarker, type MarkerCueTrack } from '@shared/parsers/tracks/MarkerCueTrack';
	import CueTimeEditor from './CueTimeEditor.svelte';

	interface Props {
		cueTrack: MarkerCueTrack;
		durationMilliseconds: number;
	}

	// TODO: Fix this editor getting out of sync on SAVE / Discard

	let { cueTrack, durationMilliseconds }: Props = $props();

	let markers = $derived.by(() => cueTrack.markers ?? []);

	function handleDelete(marker: CueMarker) {
		if (!cueTrack) return;
		const index = cueTrack.markers.findIndex(m => m === marker);
		if (index === -1) {
			console.warn(`MarkerCueDetails: Marker not found in cueTrack.`);
			return;
		}

		cueTrack.markers.splice(index, 1);
		cueTrack.hasChanges = true;
	}

	function handleTimeChange(marker: CueMarker, timeMs: number) {
		if (marker.timeMs === timeMs) return;
		marker.timeMs = timeMs;
		cueTrack.hasChanges = true;
	}
</script>

<section class="marker-details" aria-label="Cue editor">
	<h3>Marker details</h3>
	{#if markers.length === 0}
		<p class="empty-state">No cues yet. Use + on the timeline to add one.</p>
	{/if}

	<div class="marker-list">
		{#each markers as marker, index (marker.id)}
			<div class="marker-row" id="marker-{marker.id}">
				<button
					type="button"
					class="delete-button"
					aria-label={`Delete cue ${marker.name}`}
					title="Delete cue"
					onclick={() => handleDelete(marker)}
				>&times;</button>
				<input
					class="cue-name"
					type="text"
					maxlength="10"
					value={marker.name}
					aria-label="Cue {index + 1} name"
					onchange={(event) => {
						const nextName = event.currentTarget.value.trim();
						if (nextName && nextName !== marker.name) {
							marker.name = nextName;
							cueTrack.hasChanges = true;
						} else {
							event.currentTarget.value = marker.name;
						}
					}}
					onkeydown={(event) => {
						if (event.key === 'Enter') {
							event.preventDefault();
							event.currentTarget.blur();
						} else if (event.key === 'Escape') {
							event.currentTarget.value = marker.name;
							event.currentTarget.blur();
						}
					}}
				/>
				<CueTimeEditor
					timeMs={marker.timeMs}
					maxMs={durationMilliseconds}
					label={`Cue ${index + 1}`}
					onchange={(timeMs) => handleTimeChange(marker, timeMs)}
				/>
				<input
					class="cue-color"
					type="color"
					value={marker.color}
					aria-label="Cue {index + 1} color"
					onchange={(event) => {
						marker.color = event.currentTarget.value;
						cueTrack.hasChanges = true;
					}}
				/>
			</div>
		{/each}
	</div>
</section>

<style>
	.marker-details {
		display: grid;
		gap: 6px;
	}

	.marker-details h3 {
		margin: 0;
		color: var(--ed-text);
		font-size: 15px;
		font-weight: 600;
	}

	.empty-state {
		margin: 0;
		color: var(--ed-text-muted);
		font-size: 13px;
	}

	.marker-list {
		display: grid;
		gap: 3px;
	}

	.marker-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		padding: 3px 4px;
		border-radius: 4px;
	}

	.marker-row:hover,
	.marker-row:focus-within {
		background: var(--ed-bg-sunken);
	}

	.cue-name {
		flex: 0 0 82px;
		width: 82px;
		min-width: 0;
		padding: 4px 6px;
		border: 1px solid var(--ed-border);
		border-radius: 3px;
		background: var(--ed-bg);
		color: var(--ed-text);
		font: inherit;
		font-size: 12px;
	}

	.cue-color {
		flex: 0 0 26px;
		width: 26px;
		height: 26px;
		padding: 1px;
		border: 1px solid var(--ed-border);
		border-radius: 3px;
		background: var(--ed-bg);
	}

	.delete-button {
		flex: 0 0 auto;
		min-height: 24px;
		padding: 1px 7px;
		border: 1px solid var(--ed-border);
		border-radius: 3px;
		background: var(--ed-bg);
		color: var(--ed-text-muted);
		cursor: pointer;
		font: inherit;
		font-size: 14px;
		line-height: 1;
	}

	.delete-button:hover,
	.delete-button:focus-visible {
		color: var(--ed-danger);
		border-color: var(--ed-danger);
	}

	@media (max-width: 700px) {
		.cue-name {
			flex-basis: 70px;
			width: 70px;
		}
	}
</style>
