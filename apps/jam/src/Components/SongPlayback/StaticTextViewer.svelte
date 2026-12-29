<script lang="ts">
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import type { CueMarker } from '@shared/parsers/tracks/MarkerCueTrack';
	import {
		readCueLines,
		readCuePrerollMs,
		readDisplayRows,
		readTextTrackConfiguration
	} from '@shared/parsers/tracks/TextTrack';
	import { cueLineStateAt } from '@shared/display/staticTextDisplay';

	interface Props {
		text: string;
		track: Track;
		cueMarkers?: CueMarker[];
		tick?: number;
	}

	let { text, track, cueMarkers = [], tick = 0 }: Props = $props();

	const config = $derived(readTextTrackConfiguration(track.configuration));
	const cueLines = $derived(readCueLines(config));
	const cuePrerollMs = $derived(readCuePrerollMs(config));
	const displayRows = $derived(readDisplayRows(config));
	const lines = $derived(text === '' ? [] : text.split(/\r?\n/u));
	const lineState = $derived(cueLineStateAt(cueMarkers, cueLines, lines.length, tick, cuePrerollMs));

	let viewport = $state<HTMLDivElement | null>(null);
	let lastScrolledLine = -1;
	let lastDisplayRows = -1;

	// A cue moves the view only when its target line is outside the visible rows. Manual scrolling
	// in between cues is left alone.
	$effect(() => {
		const index = lineState.lineIndex;
		const rows = displayRows;

		if (rows !== lastDisplayRows) {
			lastDisplayRows = rows;
			lastScrolledLine = -1;
		}

		if (!viewport || lines.length === 0 || index === lastScrolledLine) return;
		lastScrolledLine = index;

		const line = viewport.querySelector<HTMLElement>(`[data-line-index="${index}"]`);
		if (!line) return;

		const lineRect = line.getBoundingClientRect();
		const viewportRect = viewport.getBoundingClientRect();
		if (lineRect.top < viewportRect.top || lineRect.bottom > viewportRect.bottom) {
			viewport.scrollTop += lineRect.top - viewportRect.top;
		}
	});
</script>

<div
	class="static-text-viewer"
	bind:this={viewport}
	style={`--display-rows:${displayRows}`}
>
	{#if lines.length === 0}
		<p class="empty">No text found.</p>
	{:else}
		{#each lines as line, index (index)}
			<div
				class={index === lineState.lineIndex ? 'line current' : 'line'}
				data-line-index={index}
			>{line || ' '}</div>
		{/each}
	{/if}
</div>

<style>
	.static-text-viewer {
		--row-height: 1.8rem;
		box-sizing: border-box;
		height: calc(var(--display-rows) * var(--row-height) + 1.5rem);
		padding: 0.75rem 1rem;
		overflow: auto;
		color: var(--sg-text-muted);
		font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
		font-size: clamp(0.85rem, 1.4vw, 1.1rem);
		line-height: 1.45;
		text-align: left;
	}

	.line {
		display: flex;
		align-items: center;
		min-height: var(--row-height);
		padding: 0 0.5rem;
		border-radius: 0.35rem;
		overflow: hidden;
		text-overflow: clip;
		white-space: pre;
	}

	.line.current {
		background: rgb(255 255 255 / 7%);
		color: var(--sg-text-strong);
	}

	.empty {
		margin: 0;
		color: var(--sg-text-muted);
		font-family: system-ui, -apple-system, sans-serif;
	}
</style>
