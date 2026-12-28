<script lang="ts">
	import type { CueMarker } from '@shared/parsers/tracks/MarkerCueTrack';
	import { formatPosition } from '@shared/display/CueTime';

	interface Props {
		markers: CueMarker[];
		positionMs: number;
		durationMs: number;
		onSeek?: (timeMs: number) => void;
	}

	let { markers, positionMs, durationMs, onSeek }: Props = $props();

	const currentIndex = $derived.by(() => {
		let index = -1;
		for (let i = 0; i < markers.length; i += 1) {
			if (markers[i].timeMs <= positionMs) index = i;
			else break;
		}
		return index;
	});

	const current = $derived(currentIndex >= 0 ? markers[currentIndex] : undefined);
	const next = $derived(markers[currentIndex + 1]);
	const scale = $derived(Math.max(durationMs, 1));
</script>

<div class="cue-monitor">
	{#if markers.length === 0}
		<p class="empty">No cues yet. Add one on the timeline above.</p>
	{:else}
		<div class="now" style:--cue-color={current?.color ?? 'var(--ed-border)'}>
			<span class="label">Now</span>
			<button
				type="button"
				class="name"
				title="Seek to this cue"
				onclick={() => current && onSeek?.(current.timeMs)}
			>
				{current?.name ?? 'Before first cue'}
			</button>
			<span class="time">{formatPosition(current?.timeMs ?? 0)}</span>
		</div>

		{#if next}
			<div class="next">
				<span class="label">Next</span>
				<button type="button" class="next-name" onclick={() => onSeek?.(next.timeMs)}>
					{next.name}
				</button>
				<span class="time">{formatPosition(next.timeMs)}</span>
			</div>
		{/if}

		<div class="bar" aria-hidden="true">
			{#each markers as marker (marker.id)}
				<span
					class="tick"
					style:left={`${Math.min(100, (marker.timeMs / scale) * 100)}%`}
					style:background={marker.color}
				></span>
			{/each}
			<span class="playhead" style:left={`${Math.min(100, (positionMs / scale) * 100)}%`}></span>
		</div>
	{/if}
</div>

<style>
	.cue-monitor {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}

	.empty {
		margin: 0;
		color: var(--ed-text-muted);
		font-size: 12px;
	}

	.now,
	.next {
		display: flex;
		align-items: baseline;
		gap: 6px;
		min-width: 0;
	}

	.label {
		flex: 0 0 32px;
		color: var(--ed-text-faint);
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.name,
	.next-name {
		min-width: 0;
		overflow: hidden;
		padding: 0;
		border: 0;
		background: none;
		color: var(--ed-text);
		cursor: pointer;
		font: inherit;
		font-size: 14px;
		font-weight: 600;
		text-align: left;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.name {
		color: var(--cue-color);
	}

	.next-name {
		color: var(--ed-text-muted);
		font-size: 12px;
		font-weight: 500;
	}

	.name:hover,
	.next-name:hover {
		text-decoration: underline;
	}

	.time {
		margin-left: auto;
		color: var(--ed-text-muted);
		font-size: 11px;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.bar {
		position: relative;
		height: 6px;
		margin-top: 2px;
		border-radius: 3px;
		background: var(--ed-bg-sunken);
	}

	.tick {
		position: absolute;
		top: -2px;
		width: 2px;
		height: 10px;
		border-radius: 1px;
		transform: translateX(-1px);
	}

	.playhead {
		position: absolute;
		top: -3px;
		width: 2px;
		height: 12px;
		background: var(--ed-heading);
		transform: translateX(-1px);
	}
</style>
