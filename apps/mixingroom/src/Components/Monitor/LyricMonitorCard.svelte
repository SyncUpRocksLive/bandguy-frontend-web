<script lang="ts">
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import { trackContentCache } from '@/Stores/TrackContentCache.svelte';
	import { buildDisplayLines, type DisplayLine } from '@shared/display/lyricDisplay';
	import type { Lyric } from '@shared/parsers/lyrics/Lyrics';
	import { formatPosition } from '@shared/display/CueTime';

	interface Props {
		track: Track;
		positionMs: number;
		onSeek?: (timeMs: number) => void;
		/** Story/preview override; the app reads the cached track content instead. */
		lyrics?: Lyric | null;
	}

	let { track, positionMs, onSeek, lyrics: lyricsOverride }: Props = $props();

	const cached = $derived(lyricsOverride === undefined ? trackContentCache.entry(track) : undefined);
	const lyrics = $derived(lyricsOverride !== undefined ? lyricsOverride : (cached?.lyric ?? null));
	const lines = $derived(lyrics ? buildDisplayLines(lyrics) : []);

	const currentIndex = $derived.by(() => {
		let index = -1;
		for (let i = 0; i < lines.length; i += 1) {
			if (lines[i].time <= positionMs) index = i;
			else break;
		}
		return index;
	});

	const current = $derived(currentIndex >= 0 ? lines[currentIndex] : undefined);
	const displayLine = $derived(current ?? lines[0]);
	const showingUpcoming = $derived(current === undefined);

	function isCellActive(line: DisplayLine, time: number, duration: number) {
		return line === current && positionMs >= time && positionMs < time + duration;
	}

	function isChordActive(line: DisplayLine, time: number, end: number) {
		return line === current && positionMs >= time && positionMs < end;
	}
</script>

<div class="lyric-monitor">
	{#if lyricsOverride === undefined && !track.fileSetId}
		<p class="empty">No lyric file uploaded yet.</p>
	{:else if lyricsOverride === undefined && cached?.error}
		<p class="error">{cached.error}</p>
	{:else if lyricsOverride === undefined && (cached?.loading || (!lyrics && !cached?.error))}
		<p class="empty">Loading lyrics…</p>
	{:else if !lyrics || lines.length === 0}
		<p class="empty">No timed lines found.</p>
	{:else}
		{#if displayLine}
			<button
				type="button"
				class="line {showingUpcoming ? 'upcoming' : 'current'}"
				title="Seek to this line"
				onclick={() => onSeek?.(displayLine.time)}
			>
				<span class="time">{formatPosition(displayLine.time)}</span>
				<span class="content">
					{#if displayLine.cells.length > 0}
						{#each displayLine.cells as cell, index (index)}
							<span class="word-group">
								{#if displayLine.showChords}
									<span class="chords">
										{#each cell.chords as mark, chordIndex (chordIndex)}
											<span class="chord" class:active={isChordActive(displayLine, mark.time, mark.end)}>
												{mark.chord}
											</span>
										{/each}
									</span>
								{/if}
								<span class="word" class:active={isCellActive(displayLine, cell.time, cell.duration)}>
									{cell.text}
								</span>
							</span>
						{/each}
					{:else if displayLine.chords.length > 0}
						<span class="chords">
							{#each displayLine.chords as mark, chordIndex (chordIndex)}
								<span class="chord" class:active={isChordActive(displayLine, mark.time, mark.end)}>
									{mark.chord}
								</span>
							{/each}
						</span>
					{:else}
						<span class="word plain" class:active={isCellActive(displayLine, displayLine.time, displayLine.duration)}>
							{displayLine.text}
						</span>
					{/if}
				</span>
			</button>
		{/if}
	{/if}
</div>

<style>
	.lyric-monitor {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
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
		display: flex;
		align-items: baseline;
		gap: 8px;
		min-width: 0;
		padding: 2px 4px;
		border: 0;
		border-radius: 4px;
		background: none;
		color: inherit;
		cursor: pointer;
		font: inherit;
		text-align: left;
	}

	.line:hover {
		background: var(--ed-bg-sunken);
	}

	.time {
		flex: 0 0 48px;
		color: var(--ed-text-faint);
		font-size: 10px;
		font-variant-numeric: tabular-nums;
	}

	.content {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 0.25rem;
		min-width: 0;
		color: var(--ed-text);
		font-size: 13px;
		line-height: 1.3;
	}

	.current .content {
		color: var(--ed-text);
	}

	.upcoming .content {
		color: var(--ed-text-muted);
	}

	.word-group {
		display: inline-flex;
		flex-direction: column;
		align-items: flex-start;
		white-space: pre;
	}

	.chords {
		display: flex;
		gap: 0.5rem;
		min-height: 1.1em;
		font-size: 10px;
		line-height: 1.1;
		white-space: pre;
	}

	.chord {
		color: var(--ed-text-faint);
	}

	.chord.active {
		color: var(--ed-accent);
	}

	.word {
		color: var(--ed-text);
		white-space: pre;
	}

	.word.plain {
		white-space: normal;
	}

	.word.active {
		color: var(--ed-accent);
	}
</style>
