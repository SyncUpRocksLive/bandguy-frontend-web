<script lang="ts">
	import CueTrackBar from '../Components/SongPlayback/CueTrackBar.svelte';

	type Scenario = 'default' | 'dense' | 'no-cues' | 'implicit-intro' | 'long-song' | 'readonly';

	interface Cue {
		id: string;
		timeMs: number;
		name: string;
		color: string;
	}

	interface ScenarioConfig {
		markers: Cue[];
		durationMs: number;
		initialTimeMs: number;
		readOnly: boolean;
		caption: string;
	}

	interface Props {
		scenario?: Scenario;
	}

	let { scenario = 'default' }: Props = $props();

	const scenarios: Record<Scenario, ScenarioConfig> = {
		default: {
			durationMs: 222_000,
			initialTimeMs: 84_000,
			readOnly: false,
			caption:
				'Click a cue line to jump, drag the bar (or the circle) to scrub. The active cue range is filled with its own colour.',
			markers: [
				{ id: 'intro', timeMs: 0, name: 'Intro', color: '#64748b' },
				{ id: 'verse-1', timeMs: 24_000, name: 'Verse 1', color: '#3b82f6' },
				{ id: 'chorus-1', timeMs: 71_000, name: 'Chorus 1', color: '#22c55e' },
				{ id: 'verse-2', timeMs: 118_000, name: 'Verse 2', color: '#3b82f6' },
				{ id: 'bridge', timeMs: 156_000, name: 'Bridge', color: '#f59e0b' },
				{ id: 'solo', timeMs: 184_000, name: 'Solo', color: '#a855f7' },
				{ id: 'outro', timeMs: 208_000, name: 'Outro', color: '#ef4444' }
			]
		},
		dense: {
			durationMs: 210_000,
			initialTimeMs: 61_000,
			readOnly: false,
			caption:
				'Twelve cues: labels only appear for the active / hovered / focused cue, so dense songs stay readable.',
			markers: [
				{ id: 'c1', timeMs: 0, name: 'Intro', color: '#64748b' },
				{ id: 'c2', timeMs: 12_000, name: 'Verse 1', color: '#3b82f6' },
				{ id: 'c3', timeMs: 34_000, name: 'Pre-CH', color: '#0ea5e9' },
				{ id: 'c4', timeMs: 44_000, name: 'Chorus 1', color: '#22c55e' },
				{ id: 'c5', timeMs: 68_000, name: 'Verse 2', color: '#3b82f6' },
				{ id: 'c6', timeMs: 90_000, name: 'Pre-CH', color: '#0ea5e9' },
				{ id: 'c7', timeMs: 100_000, name: 'Chorus 2', color: '#22c55e' },
				{ id: 'c8', timeMs: 124_000, name: 'Bridge', color: '#f59e0b' },
				{ id: 'c9', timeMs: 144_000, name: 'Break', color: '#a855f7' },
				{ id: 'c10', timeMs: 152_000, name: 'Solo', color: '#ec4899' },
				{ id: 'c11', timeMs: 176_000, name: 'Chorus 3', color: '#22c55e' },
				{ id: 'c12', timeMs: 200_000, name: 'Outro', color: '#ef4444' }
			]
		},
		'no-cues': {
			durationMs: 198_000,
			initialTimeMs: 37_000,
			readOnly: false,
			caption: 'No MarkerCue track: the bar behaves like the plain scrubber it replaces.',
			markers: []
		},
		'implicit-intro': {
			durationMs: 200_000,
			initialTimeMs: 8_000,
			readOnly: false,
			caption:
				'First cue is at 0:32, so an implicit Intro cue covers the opening section; the readout shows Intro until Verse 1 starts.',
			markers: [
				{ id: 'verse-1', timeMs: 32_000, name: 'Verse 1', color: '#3b82f6' },
				{ id: 'chorus-1', timeMs: 74_000, name: 'Chorus 1', color: '#22c55e' },
				{ id: 'bridge', timeMs: 132_000, name: 'Bridge', color: '#f59e0b' },
				{ id: 'outro', timeMs: 172_000, name: 'Outro', color: '#ef4444' }
			]
		},
		'long-song': {
			durationMs: 420_000,
			initialTimeMs: 265_000,
			readOnly: false,
			caption: 'Seven minute song — cue spacing is wide, so labels and bands breathe.',
			markers: [
				{ id: 'intro', timeMs: 0, name: 'Intro', color: '#64748b' },
				{ id: 'verse-1', timeMs: 48_000, name: 'Verse 1', color: '#3b82f6' },
				{ id: 'chorus-1', timeMs: 142_000, name: 'Chorus 1', color: '#22c55e' },
				{ id: 'jam', timeMs: 214_000, name: 'Jam', color: '#0ea5e9' },
				{ id: 'bridge', timeMs: 302_000, name: 'Bridge', color: '#f59e0b' },
				{ id: 'outro', timeMs: 384_000, name: 'Outro', color: '#ef4444' }
			]
		},
		readonly: {
			durationMs: 222_000,
			initialTimeMs: 130_000,
			readOnly: true,
			caption:
				'Guest / read-only view: same cue visuals, no scrubbing, cue lines do not respond to clicks.',
			markers: [
				{ id: 'intro', timeMs: 0, name: 'Intro', color: '#64748b' },
				{ id: 'verse-1', timeMs: 24_000, name: 'Verse 1', color: '#3b82f6' },
				{ id: 'chorus-1', timeMs: 71_000, name: 'Chorus 1', color: '#22c55e' },
				{ id: 'verse-2', timeMs: 118_000, name: 'Verse 2', color: '#3b82f6' },
				{ id: 'bridge', timeMs: 156_000, name: 'Bridge', color: '#f59e0b' },
				{ id: 'solo', timeMs: 184_000, name: 'Solo', color: '#a855f7' },
				{ id: 'outro', timeMs: 208_000, name: 'Outro', color: '#ef4444' }
			]
		}
	};

	const config = $derived(scenarios[scenario]);

	let timeMs = $state(0);

	// Re-seed the demo time whenever the scenario changes.
	$effect(() => {
		timeMs = config.initialTimeMs;
	});
</script>

<div class="story-shell">
	<div class="card">
		<p class="eyebrow">Jam · cue track bar</p>
		<h2>Cues on the scrub bar</h2>
		<CueTrackBar
			markers={config.markers}
			durationMs={config.durationMs}
			playbackTime={timeMs}
			readOnly={config.readOnly}
			onSeek={(next) => (timeMs = next)}
		/>
		<p class="caption">{config.caption}</p>
	</div>
</div>

<style>
	.story-shell {
		min-height: 100vh;
		display: grid;
		place-items: center;
		padding: 32px;
		box-sizing: border-box;
		background: radial-gradient(circle at 20% 0%, rgba(37, 99, 235, 0.18), transparent 45%), #171717;
	}

	.card {
		width: min(100%, 760px);
		max-width: 100%;
		padding: 28px 32px 24px;
		border: 1px solid rgba(148, 163, 184, 0.18);
		border-radius: 16px;
		background: rgba(15, 23, 42, 0.72);
		box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
		color: #e2e8f0;
		font-family: system-ui, -apple-system, sans-serif;
	}

	.eyebrow {
		margin: 0 0 4px;
		color: #64748b;
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.14em;
		text-transform: uppercase;
	}

	h2 {
		margin: 0 0 22px;
		font-size: 20px;
		letter-spacing: -0.01em;
		color: #f8fafc;
	}

	.caption {
		margin: 22px 0 0;
		color: #94a3b8;
		font-size: 12px;
		line-height: 1.6;
	}
</style>
