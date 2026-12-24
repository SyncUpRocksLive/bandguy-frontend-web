<script lang="ts">
	import {
		type CueMarker,
		type MarkerCueTrack
	} from '@shared/parsers/tracks/MarkerCueTrack';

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

</script>

<section class="marker-details" aria-label="Cue editor">
	<h3>Marker details</h3>
	{#if markers.length === 0}
		<p class="empty-state">No cues yet. Use + on the timeline to add one.</p>
	{/if}

	<div class="marker-list">
		{#each markers as marker, index (marker.id)}
			<div class="marker-row" id="marker-{marker.id}">
				<label>
					<span>Name</span>
					<input
						type="text"
						maxlength="10"
						value={marker.name}
						aria-label="Marker {index + 1} name"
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
				</label>
				<label>
					<span>Time (ms)</span>
					<input
						type="number"
						min="0"
						max={durationMilliseconds}
						step="1"
						value={marker.timeMs}
						aria-label="Marker {index + 1} time in milliseconds"
						onchange={(event) => {
							const nextValue = event.currentTarget.valueAsNumber;
							if (nextValue !== marker.timeMs) {
								marker.timeMs = nextValue;
								cueTrack.hasChanges = true;
							} else {
								event.currentTarget.value = String(marker.timeMs);
							}
						}}
						onkeydown={(event) => {
							if (event.key === 'Enter') {
								event.preventDefault();
								event.currentTarget.blur();
							} else if (event.key === 'Escape') {
								event.currentTarget.value = String(marker.timeMs);
								event.currentTarget.blur();
							}
						}}
					/>
				</label>
				<label class="color-field">
					<span>Color</span>
					<input
						type="color"
						value={marker.color}
						aria-label="Marker {index + 1} color"
						onchange={(event) => {
							marker.color = event.currentTarget.value;
							cueTrack.hasChanges = true;
						}}
					/>
				</label>
				<button
					type="button"
					class="delete-button"
					aria-label="Delete marker {marker.name}"
					onclick={() => handleDelete(marker)}
				>
					Delete
				</button>
			</div>
		{/each}
	</div>
</section>

<style>
	.marker-details {
		display: grid;
		gap: 8px;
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
		gap: 8px;
	}

	.marker-row {
		display: grid;
		grid-template-columns: minmax(110px, 1fr) minmax(110px, 1fr) 64px auto;
		align-items: end;
		gap: 8px;
	}

	label {
		display: grid;
		gap: 3px;
		color: var(--ed-text-muted);
		font-size: 12px;
	}

	input[type='text'],
	input[type='number'] {
		width: 100%;
		min-width: 0;
		padding: 6px 8px;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		font: inherit;
	}

	input[type='color'] {
		width: 44px;
		height: 32px;
		padding: 2px;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		background: var(--ed-bg);
	}

	button {
		min-height: 30px;
		padding: 5px 9px;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		background: var(--ed-bg);
		color: var(--ed-text);
		cursor: pointer;
		font: inherit;
	}

	.error {
		margin: 2px 0;
		color: var(--ed-danger);
		font-size: 12px;
	}

	@media (max-width: 700px) {
		.marker-row {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 64px;
		}

		.delete-button {
			grid-column: 1 / -1;
			justify-self: start;
		}
	}
</style>
