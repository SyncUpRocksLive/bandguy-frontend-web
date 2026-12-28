import { getFilesetDataByVersion, type Result } from '@shared/services/syncuprocks/musician/Api';
import { lyricsParser } from '@shared/parsers/lyrics/LyricsFileParser';
import type { Lyric } from '@shared/parsers/lyrics/Lyrics';
import type { Track } from '@shared/services/syncuprocks/musician/Types';

export interface CachedTrackContent {
	loading: boolean;
	text?: string;
	lyric?: Lyric;
	error?: string;
}

/**
 * One fetch/parse per track version, shared by the editor and the monitor cards.
 *
 * Files are immutable, so a version is a stable cache key. Saving a new version changes `versionNumber`
 * and the next read fetches the new file; `invalidate` drops the old entry when the caller knows it.
 */
class TrackContentCache {
	entries = $state<Record<string, CachedTrackContent>>({});

	#pendingText = new Map<string, Promise<Result<string>>>();
	#pendingLyrics = new Map<string, Promise<Result<Lyric>>>();

	key(track: Track): string {
		return `${track.fileSetId}:${track.versionNumber ?? 'latest'}`;
	}

	entry(track: Track): CachedTrackContent | undefined {
		if (!track.fileSetId) return undefined;
		return this.entries[this.key(track)];
	}

	async getText(track: Track): Promise<Result<string>> {
		if (!track.fileSetId) {
			return { ok: false, error: new Error('No file has been uploaded for this track.') };
		}

		const key = this.key(track);
		const cached = this.entries[key];
		if (cached?.text !== undefined) return { ok: true, value: cached.text };
		if (cached?.error && !cached.loading) return { ok: false, error: new Error(cached.error) };

		const inFlight = this.#pendingText.get(key);
		if (inFlight) return inFlight;

		const request = (async (): Promise<Result<string>> => {
			this.#set(key, { loading: true });
			const result = await getFilesetDataByVersion(track.fileSetId!, track.versionNumber);
			if (!result.ok) {
				this.#set(key, { loading: false, error: result.error.message });
				return result;
			}

			const text = await result.value.text();
			this.#set(key, { loading: false, text });
			return { ok: true, value: text };
		})();

		this.#pendingText.set(key, request);
		try {
			return await request;
		} finally {
			this.#pendingText.delete(key);
		}
	}

	async getLyrics(track: Track): Promise<Result<Lyric>> {
		if (!track.fileSetId) {
			return { ok: false, error: new Error('No file has been uploaded for this track.') };
		}

		const key = this.key(track);
		const cached = this.entries[key];
		if (cached?.lyric) return { ok: true, value: cached.lyric };
		if (cached?.error && !cached.loading) return { ok: false, error: new Error(cached.error) };

		const inFlight = this.#pendingLyrics.get(key);
		if (inFlight) return inFlight;

		const request = (async (): Promise<Result<Lyric>> => {
			const textResult = await this.getText(track);
			if (!textResult.ok) return textResult;

			try {
				const lyric = lyricsParser(textResult.value);
				this.#set(key, { loading: false, text: textResult.value, lyric });
				return { ok: true, value: lyric };
			} catch (error) {
				const message = error instanceof Error ? error.message : 'Could not parse the lyric file.';
				this.#set(key, { loading: false, text: textResult.value, error: message });
				return { ok: false, error: new Error(message) };
			}
		})();

		this.#pendingLyrics.set(key, request);
		try {
			return await request;
		} finally {
			this.#pendingLyrics.delete(key);
		}
	}

	invalidate(track: Track) {
		if (!track.fileSetId) return;

		const key = this.key(track);
		const next = { ...this.entries };
		delete next[key];
		this.entries = next;
		this.#pendingText.delete(key);
		this.#pendingLyrics.delete(key);
	}

	clear() {
		this.entries = {};
		this.#pendingText.clear();
		this.#pendingLyrics.clear();
	}

	#set(key: string, value: CachedTrackContent) {
		this.entries = { ...this.entries, [key]: value };
	}
}

export const trackContentCache = new TrackContentCache();
