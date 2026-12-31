<script lang="ts">
	import DrumSyncPanel from '../Components/TrackEditor/Editors/DrumSyncPanel.svelte';
	import {
		DRUM_PATTERN_PPQ,
		DrumEventFlag,
		DrumLane,
		buildDrumBars,
		type DrumPattern
	} from '@shared/parsers/tracks/DrumTabPattern';
	import type { DrumAlignment, DrumCueLike } from '@shared/parsers/tracks/DrumAlignment';

	interface Props {
		positionMs?: number;
	}

	let { positionMs = 34_000 }: Props = $props();

	const BAR = DRUM_PATTERN_PPQ * 4;

	function hits() {
		const events = [];
		for (let bar = 0; bar < 16; bar += 1) {
			const start = bar * BAR;
			for (let beat = 0; beat < 4; beat += 1) {
				const tick = start + beat * DRUM_PATTERN_PPQ;
				events.push({ tick, lane: DrumLane.HiHat, velocity: 78, flags: 0 });
				if (beat % 2 === 0) {
					events.push({ tick, lane: DrumLane.BassDrum, velocity: 112, flags: DrumEventFlag.Accent });
				}
				if (beat % 2 === 1) {
					events.push({ tick, lane: DrumLane.Snare, velocity: 104, flags: 0 });
				}
			}
			if (bar % 8 === 0) {
				events.push({ tick: start, lane: DrumLane.Crash1, velocity: 118, flags: DrumEventFlag.Accent });
			}
		}
		return events;
	}

	const pattern: DrumPattern = {
		ppq: DRUM_PATTERN_PPQ,
		barCount: 16,
		tempos: [{ tick: 0, bpm: 120 }],
		meters: [{ tick: 0, numerator: 4, denominator: 4 }],
		hits: hits(),
		sections: []
	};

	const bars = buildDrumBars(pattern);

	const cues: DrumCueLike[] = [
		{ id: 'intro', name: 'Cue A', timeMs: 2_140 },
		{ id: 'verse', name: 'Cue B', timeMs: 18_020 },
		{ id: 'chorus', name: 'Cue C', timeMs: 33_960 },
		{ id: 'bridge', name: 'Cue D', timeMs: 52_380 }
	];

	let selectedTick = $state<number | null>(null);

	let alignment = $state<DrumAlignment>({
		version: 1,
		anchors: [
			{ tick: 0, ms: 2_140 },
			{ tick: BAR * 8, ms: 33_960 }
		]
	});
</script>

<div class="story-shell">
	<DrumSyncPanel
		{pattern}
		{bars}
		{alignment}
		{cues}
		{positionMs}
		{selectedTick}
		onselecttick={(tick) => (selectedTick = tick)}
		onchange={(next) => (alignment = next)}
		onseek={() => {}}
	/>
	<pre>{JSON.stringify(alignment, null, 1)}</pre>
</div>

<style>
	.story-shell {
		padding: 16px;
		background-color: var(--ed-bg);
		color: var(--ed-text);
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	pre {
		font-size: 11px;
		color: var(--ed-text-muted);
		margin: 0;
	}
</style>
