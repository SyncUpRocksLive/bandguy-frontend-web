<script lang="ts">
	import RichLyricEditor from '@/Components/TrackEditor/Editors/Lyrics/RichLyricEditor.svelte';
	import { lyricsParser } from '@shared/parsers/lyrics/LyricsFileParser';
	import { ensureWords } from '@shared/parsers/lyrics/LyricEdit';
	import type { Lyric } from '@shared/parsers/lyrics/Lyrics';
	import { formatPosition } from '@shared/display/CueTime';

	interface Props {
		positionMs?: number;
	}

	let { positionMs = 3_500 }: Props = $props();

	const durationMs = 14_000;

	// Invented words only - this is an editor demo, not a real song.
	const initial = ensureWords(
		lyricsParser(
			[
				'[00:00.00]It is a test line',
				'[00:03.00]{00:03.20,C}hello world{00:04.20,G}',
				'[00:06.00]{00:06.10,Am}another made up line{00:07.60,F}',
				'[00:09.00]{00:09.00,C}end of the test'
			].join('\n')
		),
		durationMs
	);

	let lyric = $state<Lyric>(initial);
	let tick = $state(positionMs);

	$effect(() => {
		tick = positionMs;
	});
</script>

<div class="story-shell">
	<header>
		<div>
			<p class="eyebrow">Mixing room · rich lyric editor</p>
			<h2>Line and word timing</h2>
			<p class="caption">
				Interactive mode from the timed lyric editor. Drag a line to reorder, select a word, stamp it at the
				playhead, or insert a chord. Synthetic text only.
			</p>
		</div>
		<div class="position">
			<label>
				Playhead
				<input type="range" min="0" max={durationMs} step="50" bind:value={tick} />
			</label>
			<span>{formatPosition(tick)} / {formatPosition(durationMs)}</span>
		</div>
	</header>

	<div class="editor-shell">
		<RichLyricEditor
			{lyric}
			positionMs={tick}
			{durationMs}
			onchange={(next) => (lyric = next)}
		/>
	</div>
</div>

<style>
	.story-shell {
		display: flex;
		flex-direction: column;
		height: 100vh;
		padding: 16px;
		gap: 12px;
		background: var(--ed-bg-sunken);
		color: var(--ed-text);
		box-sizing: border-box;
	}

	header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 16px;
	}

	.eyebrow {
		margin: 0 0 2px;
		color: var(--ed-accent);
		font-size: 11px;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	h2 {
		margin: 0;
		font-size: 20px;
	}

	.caption {
		max-width: 60ch;
		margin: 4px 0 0;
		color: var(--ed-text-muted);
		font-size: 12px;
		line-height: 1.4;
	}

	.position {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 4px;
		color: var(--ed-text-muted);
		font-size: 11px;
		white-space: nowrap;
	}

	.position label {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.position input {
		width: 180px;
	}

	.editor-shell {
		flex: 1;
		min-height: 0;
		overflow: hidden;
		border: 1px solid var(--ed-border);
		border-radius: 6px;
		background: var(--ed-bg);
	}
</style>
