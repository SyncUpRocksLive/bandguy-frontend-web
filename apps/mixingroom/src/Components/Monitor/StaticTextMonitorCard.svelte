<script lang="ts">
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import type { CueMarker } from '@shared/parsers/tracks/MarkerCueTrack';
	import {
		readCueLines,
		readCuePrerollMs,
		readTextTrackConfiguration
	} from '@shared/parsers/tracks/TextTrack';
	import { cueLineStateAt } from '@shared/display/staticTextDisplay';
	import { trackContentCache } from '@/Stores/TrackContentCache.svelte';

	interface Props {
		track: Track;
		cueMarkers?: Pick<CueMarker, 'id' | 'timeMs'>[];
		positionMs?: number;
		/** Story/preview override; the app reads the cached track content instead. */
		text?: string;
	}

	let { track, cueMarkers = [], positionMs = 0, text }: Props = $props();

	const cached = $derived(text === undefined ? trackContentCache.entry(track) : undefined);
	const content = $derived(text !== undefined ? text : (cached?.text ?? ''));
	const lines = $derived(content === '' ? [] : content.split(/\r?\n/u));
	const textConfig = $derived(readTextTrackConfiguration(track.configuration));
	const cueLines = $derived(readCueLines(textConfig));
	const cuePrerollMs = $derived(readCuePrerollMs(textConfig));
	const lineState = $derived(cueLineStateAt(cueMarkers, cueLines, lines.length, positionMs, cuePrerollMs));
	const currentLineIndex = $derived(lineState.lineIndex);
	const visibleLines = $derived.by(() => {
		const visible = lines.slice(currentLineIndex, currentLineIndex + 2);
		while (visible.length < 2) visible.push('');
		return visible;
	});

	$effect(() => {
		if (text !== undefined || !track.fileSetId) return;
		void trackContentCache.getText(track);
	});
</script>

<div class="static-monitor">
	{#if text === undefined && !track.fileSetId}
		<p class="empty">No lyric file uploaded yet.</p>
	{:else if text === undefined && cached?.error}
		<p class="error">{cached.error}</p>
	{:else if text === undefined && (cached?.loading || !cached)}
		<p class="empty">Loading lyrics…</p>
	{:else if lines.length === 0}
		<p class="empty">No lyric text found.</p>
	{:else}
		{#each visibleLines as line, index (currentLineIndex + index)}
			<p class={index === 0 ? 'line current' : 'line'} title={line || undefined}>{line || ' '}</p>
		{/each}
		{#if lineState.prerollFraction !== null}
			<div class="preroll-track" aria-hidden="true">
				<span style:width={`${lineState.prerollFraction * 100}%`}></span>
			</div>
		{/if}
	{/if}
</div>

<style>
	.static-monitor {
		position: relative;
		display: flex;
		flex-direction: column;
		min-width: 0;
		padding-bottom: 3px;
	}

	.empty,
	.error {
		margin: 0;
		font-size: 12px;
	}

	.empty {
		color: var(--ed-text-muted);
	}

	.error {
		color: var(--ed-danger);
	}

	.line {
		margin: 0;
		padding: 1px 4px;
		border-radius: 3px;
		color: var(--ed-text-faint);
		font-size: 12px;
		line-height: 1.4;
		overflow: hidden;
		text-overflow: clip;
		white-space: pre;
	}

	.line.current {
		background: var(--ed-bg-sunken);
		color: var(--ed-accent);
	}

	.preroll-track {
		position: absolute;
		right: 4px;
		bottom: 0;
		left: 4px;
		display: flex;
		height: 2px;
		justify-content: center;
	}

	.preroll-track span {
		height: 100%;
		border-radius: 1px;
		background: var(--ed-accent);
		opacity: 0.65;
	}
</style>
