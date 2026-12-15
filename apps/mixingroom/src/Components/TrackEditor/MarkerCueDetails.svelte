<script lang="ts">
	import {
		validateMarkerCueDocument,
		type MarkerCueMarker
	} from '@shared/services/syncuprocks/musician/MarkerCue';

	interface Props {
		markers: MarkerCueMarker[];
		durationMilliseconds: number;
		onupdate?: (markerId: string, patch: Partial<MarkerCueMarker>) => void;
		ondelete?: (markerId: string) => void;
	}

	let { markers, durationMilliseconds, onupdate, ondelete }: Props = $props();

	const validationError = $derived(
		validateMarkerCueDocument({ schemaVersion: 1, markers }, durationMilliseconds)
	);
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
						oninput={(event) => onupdate?.(marker.id, { name: event.currentTarget.value })}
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
						oninput={(event) => onupdate?.(marker.id, { timeMs: event.currentTarget.valueAsNumber })}
					/>
				</label>
				<label class="color-field">
					<span>Color</span>
					<input
						type="color"
						value={marker.color}
						aria-label="Marker {index + 1} color"
						oninput={(event) => onupdate?.(marker.id, { color: event.currentTarget.value })}
					/>
				</label>
				<button
					type="button"
					class="delete-button"
					aria-label="Delete marker {marker.name}"
					onclick={() => ondelete?.(marker.id)}
				>
					Delete
				</button>
			</div>
		{/each}
	</div>

	{#if validationError}
		<p class="error" role="alert">{validationError}</p>
	{/if}
</section>

<style>
	.marker-details {
		display: grid;
		gap: 8px;
	}

	.marker-details h3 {
		margin: 0;
		color: #34445a;
		font-size: 15px;
		font-weight: 600;
	}

	.empty-state {
		margin: 0;
		color: #536173;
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
		color: #526174;
		font-size: 12px;
	}

	input[type='text'],
	input[type='number'] {
		width: 100%;
		min-width: 0;
		padding: 6px 8px;
		border: 1px solid #cbd4df;
		border-radius: 4px;
		font: inherit;
	}

	input[type='color'] {
		width: 44px;
		height: 32px;
		padding: 2px;
		border: 1px solid #cbd4df;
		border-radius: 4px;
		background: white;
	}

	button {
		min-height: 30px;
		padding: 5px 9px;
		border: 1px solid #cbd4df;
		border-radius: 4px;
		background: white;
		color: #263445;
		cursor: pointer;
		font: inherit;
	}

	.error {
		margin: 2px 0;
		color: #a32222;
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
