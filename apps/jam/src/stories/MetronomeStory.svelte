<script lang="ts">
	import { onDestroy } from 'svelte';
	import Metronome from '../Components/SongPlayback/Metronome.svelte';
	import { syncStore, type Marker, type SyncStoreItems } from '@/Stores/SyncStore.svelte';

	interface Props {
		mode?: 'drummer' | 'tablet' | 'phone';
		initialTime?: number;
	}

	let { mode = 'drummer', initialTime = 28100 }: Props = $props();

	const duration = 60000;
	const updateInterval = 50;
	const markers: Marker[] = [
		{ id: 'intro', timeMs: 0, beat: 1, name: 'Intro', color: '#3366CC' },
		{ id: 'intro-2', timeMs: 2353, beat: 5, name: 'Intro', color: '#3366CC' },
		{ id: 'verse-1', timeMs: 9350, beat: 17, name: 'Verse 1', color: '#33AA66' },
		{ id: 'chorus-1', timeMs: 28100, beat: 49, name: 'Chorus 1', color: '#CC6633' },
		{ id: 'bridge', timeMs: 47000, beat: 81, name: 'Bridge', color: '#AA55CC' },
		{ id: 'outro', timeMs: 56412, beat: 97, name: 'Outro', color: '#3366CC' }
	];

	const currentSong = {
		durationMilliseconds: duration
	} as SyncStoreItems['currentSong'];

	let playbackTime = $state(28100);
	let isPlaying = $state(false);
	let timerId: ReturnType<typeof setTimeout> | undefined;
	let playbackStartedAt = 0;
	let startingPosition = 0;

	$effect(() => {
		syncStore.updateState({
			currentSong,
			currentSongMarkers: markers,
			playbackTimeMilliseconds: playbackTime
		});
	});

	$effect(() => {
		playbackTime = initialTime;
	});

	function seek(time: number) {
		playbackTime = time;
		if (isPlaying) {
			playbackStartedAt = performance.now();
			startingPosition = time;
		}
	}

	function updatePlayback() {
		const elapsed = performance.now() - playbackStartedAt;
		playbackTime = Math.min(duration, startingPosition + elapsed);

		if (playbackTime >= duration) {
			isPlaying = false;
			timerId = undefined;
			return;
		}

		const timeToNextUpdate = updateInterval - (elapsed % updateInterval);
		timerId = setTimeout(updatePlayback, timeToNextUpdate);
	}

	function togglePlayback() {
		if (isPlaying) {
			if (timerId !== undefined) clearTimeout(timerId);
			playbackTime = Math.min(duration, startingPosition + performance.now() - playbackStartedAt);
			timerId = undefined;
			isPlaying = false;
			return;
		}

		if (playbackTime >= duration) playbackTime = 0;
		startingPosition = playbackTime;
		playbackStartedAt = performance.now();
		isPlaying = true;
		updatePlayback();
	}

	function formatTime(time: number) {
		const seconds = Math.floor(time / 1000);
		return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
	}

	onDestroy(() => {
		if (timerId !== undefined) clearTimeout(timerId);
	});
</script>

<Metronome {mode}>
	<div slot="content" class="story-content">
		<h1>Tablet Content</h1>
		<p>Lyrics and chord content can be rendered alongside the metronome.</p>
	</div>
	<div slot="lyrics" class="story-lyrics">
		<h1>Verse 1</h1>
		<p>The phone layout keeps the pulse compact while lyrics remain visible.</p>
	</div>
</Metronome>

<div class="playback-controls">
	<button type="button" onclick={togglePlayback} aria-pressed={isPlaying}>
		{isPlaying ? 'Pause' : 'Play'}
	</button>
	<label for="metronome-playback-position">
		<span>Playback position</span>
		<input
			id="metronome-playback-position"
			type="range"
			min="0"
			max={duration}
			step="10"
			value={playbackTime}
			oninput={(event) => seek(Number(event.currentTarget.value))}
			aria-valuetext={formatTime(playbackTime)}
		/>
		<output>{formatTime(playbackTime)} / {formatTime(duration)}</output>
	</label>
</div>

<style>
	.playback-controls {
		position: fixed;
		z-index: 1;
		right: 1rem;
		bottom: 1rem;
		left: 1rem;
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 0.75rem 1rem;
		border: 1px solid #334155;
		border-radius: 0.75rem;
		background: rgb(15 23 42 / 95%);
		color: white;
		font-family: sans-serif;
	}

	.playback-controls button {
		min-width: 5rem;
		padding: 0.5rem 1rem;
		border: 0;
		border-radius: 0.375rem;
		background: #3b82f6;
		color: white;
		font: inherit;
		cursor: pointer;
	}

	.playback-controls label {
		display: grid;
		flex: 1;
		grid-template-columns: auto minmax(0, 1fr) auto;
		align-items: center;
		gap: 0.75rem;
		font-size: 0.875rem;
	}

	.playback-controls input {
		width: 100%;
		accent-color: #60a5fa;
	}

	.story-content {
		padding: 2rem;
	}

	.story-lyrics {
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		text-align: center;
	}

	@media (max-width: 600px) {
		.playback-controls {
			right: 0.5rem;
			bottom: 0.5rem;
			left: 0.5rem;
			gap: 0.5rem;
			padding: 0.5rem;
		}

		.playback-controls label {
			grid-template-columns: minmax(0, 1fr) auto;
			gap: 0.25rem 0.5rem;
		}

		.playback-controls label span {
			display: none;
		}

		.playback-controls input {
			grid-column: 1 / -1;
			grid-row: 1;
		}
	}
</style>
