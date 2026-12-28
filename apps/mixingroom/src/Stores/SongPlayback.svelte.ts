/**
 * One song clock for the mixing room: the cue timeline, the monitor dock and every editor share it.
 *
 * While an audio element is registered it is authoritative - position is read from `currentTime`. Without
 * audio the same clock is advanced by a requestAnimationFrame simulation, so cue placement works either way.
 *
 * The element is owned by the monitor dock, not by an editor pane, so selecting a different track never
 * stops playback.
 */
class SongPlayback {
	positionMs = $state(0);
	isPlaying = $state(false);
	durationMs = $state(0);
	audio = $state<HTMLAudioElement | null>(null);

	#frame: number | null = null;
	#lastFrameTime = 0;

	/** The dock owns the only audio element. Registering null pauses and detaches it. */
	registerAudio(audio: HTMLAudioElement | null) {
		if (this.audio === audio) return;

		if (this.audio) {
			this.audio.pause();
			this.audio = null;
		}

		this.#stopFrame();

		if (!audio) {
			this.isPlaying = false;
			return;
		}

		this.audio = audio;
		this.#syncAudioPosition();
		if (this.isPlaying) {
			const started = audio.play();
			if (started) {
				void started.catch(() => {
					this.isPlaying = false;
					this.#stopFrame();
				});
			}
			this.#startFrame();
		}
	}

	setDuration(milliseconds: number) {
		const next = Math.max(0, Math.round(milliseconds));
		if (next === this.durationMs) return;

		this.durationMs = next;
		if (next > 0 && this.positionMs > next) this.positionMs = next;
	}

	/** Position from an audio element's own event handlers. */
	setPosition(milliseconds: number) {
		const next = Math.max(0, Math.round(milliseconds));
		this.positionMs = this.durationMs > 0 ? Math.min(next, this.durationMs) : next;
	}

	/** Play state from an audio element's own event handlers. */
	setPlaying(playing: boolean) {
		if (playing === this.isPlaying) {
			if (playing) this.#startFrame();
			else this.#stopFrame();
			return;
		}

		this.isPlaying = playing;
		if (playing) this.#startFrame();
		else this.#stopFrame();
	}

	play() {
		const audio = this.audio;
		if (audio) {
			if (this.durationMs > 0 && this.positionMs >= this.durationMs) this.seek(0);
			this.isPlaying = true;
			this.#startFrame();

			const started = audio.play();
			if (started) {
				void started.catch(() => {
					this.isPlaying = false;
					this.#stopFrame();
				});
			}
			return;
		}

		if (this.durationMs <= 0) return;
		if (this.positionMs >= this.durationMs) this.seek(0);

		this.isPlaying = true;
		this.#lastFrameTime = performance.now();
		this.#startFrame();
	}

	pause() {
		this.audio?.pause();
		this.isPlaying = false;
		this.#stopFrame();
	}

	toggle() {
		if (this.isPlaying) this.pause();
		else this.play();
	}

	seek(milliseconds: number) {
		const max = this.durationMs > 0 ? this.durationMs : Number.MAX_SAFE_INTEGER;
		const next = Math.min(Math.max(0, Math.round(milliseconds)), max);
		this.positionMs = next;

		const audio = this.audio;
		if (!audio) return;

		try {
			audio.currentTime = next / 1000;
		} catch {
			// Metadata may not be loaded yet; the dock re-applies the position on `loadedmetadata`.
		}
	}

	reset() {
		this.pause();
		this.positionMs = 0;
		this.durationMs = 0;
		this.isPlaying = false;
	}

	#syncAudioPosition() {
		const audio = this.audio;
		if (!audio) return;

		try {
			audio.currentTime = this.positionMs / 1000;
		} catch {
			// Ignored until metadata is available.
		}
	}

	#startFrame() {
		if (this.#frame !== null) return;

		this.#lastFrameTime = performance.now();
		this.#frame = requestAnimationFrame((timestamp) => this.#advance(timestamp));
	}

	#stopFrame() {
		if (this.#frame === null) return;

		cancelAnimationFrame(this.#frame);
		this.#frame = null;
	}

	#advance(timestamp: number) {
		this.#frame = null;
		if (!this.isPlaying) return;

		const audio = this.audio;
		if (audio) {
			// `timeupdate` is too coarse for word-level highlighting, so read the element directly.
			if (Number.isFinite(audio.currentTime)) {
				const next = Math.round(audio.currentTime * 1000);
				this.positionMs = this.durationMs > 0 ? Math.min(next, this.durationMs) : next;
			}

			if (audio.ended || (this.durationMs > 0 && this.positionMs >= this.durationMs)) {
				this.pause();
				return;
			}
		} else {
			const delta = timestamp - this.#lastFrameTime;
			this.#lastFrameTime = timestamp;

			const next = this.positionMs + delta;
			if (this.durationMs > 0 && next >= this.durationMs) {
				this.positionMs = this.durationMs;
				this.isPlaying = false;
				return;
			}

			this.positionMs = Math.round(next);
		}

		this.#frame = requestAnimationFrame((nextTimestamp) => this.#advance(nextTimestamp));
	}
}

export const songPlayback = new SongPlayback();
