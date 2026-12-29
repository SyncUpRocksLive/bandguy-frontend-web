<script lang="ts">
	import CueMonitorCard from '@/Components/Monitor/CueMonitorCard.svelte';
	import LyricMonitorCard from '@/Components/Monitor/LyricMonitorCard.svelte';
	import StaticTextMonitorCard from '@/Components/Monitor/StaticTextMonitorCard.svelte';
	import { lyricsParser } from '@shared/parsers/lyrics/LyricsFileParser';
	import type { CueMarker } from '@shared/parsers/tracks/MarkerCueTrack';
	import { TrackType, type Track } from '@shared/services/syncuprocks/musician/Types';
	import { formatPosition } from '@shared/display/CueTime';

	interface Props {
		positionMs?: number;
	}

	let { positionMs = 0 }: Props = $props();

	const durationMs = 14_000;

	// Invented words only - this is a format demo, not a real song.
	const lyrics = lyricsParser(
		[
			'[00:00.00]It is a test line',
			'[00:03.00]{00:03.20,C}hello world{00:04.20,G}',
			'[00:06.00]{00:06.10,Am}another made up line{00:07.60,F}',
			'[00:09.00]{00:09.00,C}end of the test'
		].join('\n')
	);

	const track: Track = {
		id: 1,
		songId: 1,
		name: 'Timed lyrics',
		type: TrackType.Player,
		format: 'Lyric',
		createdAtMsUtc: 0
	};

	// Invented words only - this is a format demo, not a real song.
	const staticText = [
		'It is a test line',
		'Another made up line',
		'hello world',
		'End of the test',
		'A different made up line',
		'One more test line',
		'end of the demo',
		'Last invented line'
	].join('\n');

	const staticTrack: Track = {
		id: 2,
		songId: 1,
		name: 'Static lyrics',
		type: TrackType.Player,
		format: 'Text',
		createdAtMsUtc: 0,
		configuration: JSON.stringify({
			cueLines: { intro: 1, verse: 3, chorus: 6 },
			cuePrerollMs: { verse: 500, chorus: 1_100 }
		})
	};

	const markers: CueMarker[] = [
		{ id: 'intro', timeMs: 0, name: 'Intro', color: '#3366CC' },
		{ id: 'verse', timeMs: 3_000, name: 'Verse', color: '#2A9D8F' },
		{ id: 'chorus', timeMs: 9_000, name: 'Chorus', color: '#E4572E' }
	];

	let tick = $state(positionMs);
	let playing = $state(false);
	let frame: number | undefined;

	$effect(() => {
		tick = positionMs;
	});

	$effect(() => {
		if (!playing) return;

		let last = performance.now();
		const step = (now: number) => {
			tick = (tick + now - last) % durationMs;
			last = now;
			frame = requestAnimationFrame(step);
		};

		frame = requestAnimationFrame(step);
		return () => {
			if (frame !== undefined) cancelAnimationFrame(frame);
			frame = undefined;
		};
	});
</script>

<div class="story-shell">
	<header>
		<div>
			<p class="eyebrow">Mixing room · monitor cards</p>
			<h2>Song Monitor cards</h2>
			<p class="caption">
				The audio card is not shown here (it owns a real element). These are the cue, lyric, and static-text cards
				the dock renders while you edit another track. Synthetic lyric text only.
			</p>
		</div>
		<div class="transport">
			<button type="button" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
			<span>{formatPosition(tick)} / {formatPosition(durationMs)}</span>
			<input
				type="range"
				min="0"
				max={durationMs}
				step="50"
				value={tick}
				oninput={(event) => (tick = event.currentTarget.valueAsNumber)}
			/>
		</div>
	</header>

	<div class="cards">
		<div class="card">
			<h3>Cues</h3>
			<CueMonitorCard {markers} positionMs={tick} durationMs={durationMs} onSeek={(time) => (tick = time)} />
		</div>
		<div class="card">
			<h3>Lyrics</h3>
			<LyricMonitorCard {track} positionMs={tick} lyrics={lyrics} onSeek={(time) => (tick = time)} />
		</div>
		<div class="card">
			<h3>Static lyrics</h3>
			<StaticTextMonitorCard
				cueMarkers={markers}
				positionMs={tick}
				text={staticText}
				track={staticTrack}
			/>
		</div>
	</div>
</div>

<style>
	.story-shell {
		display: flex;
		flex-direction: column;
		gap: 16px;
		min-height: 100vh;
		padding: 32px;
		box-sizing: border-box;
		background: var(--sg-bg-deep);
		color: var(--sg-text);
		font-family: system-ui, -apple-system, sans-serif;
	}

	header {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: 16px;
	}

	.eyebrow {
		margin: 0 0 4px;
		color: var(--sg-text-muted);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.14em;
		text-transform: uppercase;
	}

	h2 {
		margin: 0 0 6px;
		color: var(--sg-text-strong);
		font-size: 20px;
	}

	h3 {
		margin: 0 0 8px;
		color: var(--sg-text-muted);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.1em;
		text-transform: uppercase;
	}

	.caption {
		max-width: 54rem;
		margin: 0;
		color: var(--sg-text-muted);
		font-size: 13px;
		line-height: 1.45;
	}

	.transport {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: min(100%, 420px);
	}

	.transport button {
		padding: 6px 12px;
		border: 1px solid var(--sg-border);
		border-radius: 5px;
		background: var(--sg-surface);
		color: var(--sg-text);
		cursor: pointer;
		font: inherit;
	}

	.transport span {
		color: var(--sg-text-muted);
		font-size: 12px;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.transport input {
		flex: 1;
		accent-color: var(--sg-accent);
	}

	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
		gap: 12px;
		max-width: 900px;
	}

	.card {
		padding: 12px;
		border: 1px solid var(--sg-border);
		border-radius: 8px;
		background: var(--sg-surface);
	}
</style>
