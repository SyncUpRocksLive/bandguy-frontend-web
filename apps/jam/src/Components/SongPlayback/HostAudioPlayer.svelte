<script lang="ts">
	interface Props {
		blob: Blob;
		playbackTimeMs: number;
		playing: boolean;
	}

	let { blob, playbackTimeMs, playing }: Props = $props();

	// The host timer is the clock. This element follows it and never feeds time back.
	// Host clock is the rAF-accumulated performance.now() state; audio follows it and never feeds time back.
	// Wide deadband + gentle rate: constant output latency (esp. Bluetooth, 150-300ms) is an offset, not drift.
	// Quartz skew is ~30ppm (~2ms/min), so warp only needs to absorb skew and re-anchor errors, never jitter.
	const HARD_SEEK_MS = 1000;
	const WARP_DEADBAND_MS = 300;
	const WARP_MAX_RATE = 0.01;
	const SEEK_JUMP_MS = 2000;

	let audioEl = $state<HTMLAudioElement | null>(null);
	let src = $state<string | null>(null);
	let error = $state<string | null>(null);
	let volume = $state(1);
	let muted = $state(false);

	let lastTargetMs = 0;
	let lastTargetAt = 0;
	let wasPlaying = playing;

	$effect(() => {
		const url = URL.createObjectURL(blob);
		src = url;
		error = null;
		lastTargetMs = 0;
		lastTargetAt = 0;

		return () => {
			URL.revokeObjectURL(url);
			if (src === url) src = null;
		};
	});

	$effect(() => {
		const audio = audioEl;
		if (!audio) return;

		audio.volume = volume;
		audio.muted = muted;
	});

	$effect(() => {
		const audio = audioEl;
		if (!audio) return;

		if (playing) {
			if (audio.readyState === 0 && !audio.currentSrc) return;
			startPlayback(audio);
		} else {
			audio.pause();
		}
	});

	$effect(() => {
		const audio = audioEl;
		const target = playbackTimeMs;
		if (!audio || audio.readyState === 0) return;

		const now = performance.now();
		if (playing !== wasPlaying) {
			wasPlaying = playing;
			lastTargetMs = target;
			lastTargetAt = now;
		}

		const expectedTarget = lastTargetMs + (playing ? Math.max(0, now - lastTargetAt) : 0);
		const jumped = playing && Math.abs(target - expectedTarget) > SEEK_JUMP_MS;
		const drift = audio.currentTime * 1000 - target;

		if (!playing) {
			audio.playbackRate = 1;
			if (Math.abs(drift) > 40) audio.currentTime = Math.max(0, target / 1000);
		} else if (jumped || Math.abs(drift) > HARD_SEEK_MS) {
			audio.playbackRate = 1;
			audio.currentTime = Math.max(0, target / 1000);
		} else if (Math.abs(drift) > WARP_DEADBAND_MS) {
			const correction = Math.max(-WARP_MAX_RATE, Math.min(WARP_MAX_RATE, -drift / 10000));
			audio.playbackRate = 1 + correction;
		} else {
			audio.playbackRate = 1;
		}

		lastTargetMs = target;
		lastTargetAt = now;
	});

	function startPlayback(audio: HTMLAudioElement) {
		const started = audio.play();
		if (!started) return;

		void started.then(
			() => {
				error = null;
			},
			(playError) => {
				if (playError instanceof DOMException && playError.name === 'AbortError') return;
				error = playError instanceof Error ? playError.message : 'Audio playback was blocked.';
			}
		);
	}

	function handleLoadedMetadata() {
		const audio = audioEl;
		if (!audio) return;

		audio.currentTime = Math.max(0, playbackTimeMs / 1000);
		audio.playbackRate = 1;
		lastTargetMs = playbackTimeMs;
		lastTargetAt = performance.now();
		wasPlaying = playing;

		if (playing && audio.paused) startPlayback(audio);
	}

	function handleError() {
		const mediaError = audioEl?.error;
		error = mediaError
			? `The audio track could not be played (media error ${mediaError.code}).`
			: 'The audio track could not be played.';
	}
</script>

<div class="host-audio">
	<audio
		bind:this={audioEl}
		{src}
		hidden
		preload="auto"
		onloadedmetadata={handleLoadedMetadata}
		onerror={handleError}
	></audio>

	<div class="audio-controls">
		<span class="audio-label">Audio</span>
		<button
			type="button"
			class="mute-btn"
			onclick={() => (muted = !muted)}
			aria-pressed={muted}
			aria-label={muted ? 'Unmute song audio' : 'Mute song audio'}
			title={muted ? 'Unmute song audio' : 'Mute song audio'}
		>
			{muted ? '🔇' : '🔊'}
		</button>
		<input
			class="volume"
			type="range"
			min="0"
			max="1"
			step="0.01"
			bind:value={volume}
			aria-label="Song audio volume"
		/>
		<span class="volume-value">{Math.round(volume * 100)}%</span>
	</div>

	{#if error}
		<div class="audio-error" role="alert">{error}</div>
	{/if}
</div>

<style>
	.host-audio {
		flex: 0 0 auto;
		margin-bottom: 8px;
		padding: 5px 8px;
		border: 1px solid var(--sg-border-subtle);
		border-radius: 6px;
		background: var(--sg-surface-sunken);
	}

	.audio-controls {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.audio-label {
		color: var(--sg-text-muted);
		font-size: 12px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.mute-btn {
		border: 0;
		background: transparent;
		cursor: pointer;
		font-size: 16px;
		line-height: 1;
		padding: 2px;
	}

	.volume {
		accent-color: var(--sg-accent);
		width: min(220px, 30vw);
	}

	.volume-value {
		color: var(--sg-text-muted);
		font-size: 12px;
		font-variant-numeric: tabular-nums;
		min-width: 34px;
		text-align: right;
	}

	.audio-error {
		margin-top: 6px;
		padding: 6px 8px;
		border: 1px solid var(--sg-danger);
		border-radius: 4px;
		color: var(--sg-danger);
		font-size: 12px;
	}
</style>
