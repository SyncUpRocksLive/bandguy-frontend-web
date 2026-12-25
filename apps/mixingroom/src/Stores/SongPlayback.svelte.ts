/**
 * One song clock for the mixing room: the cue timeline and the audio track player must agree on where the song
 * is, otherwise global cues cannot be placed against the audio.
 *
 * While an audio element is registered it is authoritative - the timeline mirrors `currentTime`. Without audio
 * the cue panel drives the same clock with a requestAnimationFrame simulation, so both paths share one position.
 */
class SongPlayback {
	positionMs = $state(0);
	isPlaying = $state(false);
	audio = $state<HTMLAudioElement | null>(null);

	registerAudio(audio: HTMLAudioElement | null) {
		if (this.audio === audio) return;

		if (this.audio) {
			this.audio.pause();
			this.audio = null;
		}

		if (!audio) {
			this.isPlaying = false;
			return;
		}

		this.audio = audio;
		this.positionMs = 0;
	}

	setPosition(milliseconds: number) {
		this.positionMs = Math.max(0, Math.round(milliseconds));
	}

	setPlaying(playing: boolean) {
		this.isPlaying = playing;
	}
}

export const songPlayback = new SongPlayback();
