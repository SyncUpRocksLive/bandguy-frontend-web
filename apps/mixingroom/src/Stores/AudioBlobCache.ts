import { getFilesetDataByVersion, type Result } from '@shared/services/syncuprocks/musician/Api';

/**
 * Session cache for audio blobs. The dock and the audio editor both need the same bytes, and a track
 * version is immutable once uploaded, so the key is fileset + version.
 */
const blobs = new Map<string, Blob>();
const pending = new Map<string, Promise<Result<Blob>>>();
const durations = new Map<string, number>();

export function audioBlobKey(filesetId: number, version?: number): string {
	return `${filesetId}:${version ?? 'latest'}`;
}

export async function getAudioBlob(filesetId: number, version?: number): Promise<Result<Blob>> {
	const key = audioBlobKey(filesetId, version);
	const cached = blobs.get(key);
	if (cached) return { ok: true, value: cached };

	const inFlight = pending.get(key);
	if (inFlight) return inFlight;

	const request = (async (): Promise<Result<Blob>> => {
		const result = await getFilesetDataByVersion(filesetId, version);
		if (result.ok) blobs.set(key, result.value);
		return result;
	})();

	pending.set(key, request);
	try {
		return await request;
	} finally {
		pending.delete(key);
	}
}

export function invalidateAudioBlob(filesetId: number, version?: number) {
	const key = audioBlobKey(filesetId, version);
	blobs.delete(key);
	durations.delete(key);
}

export function setAudioDurationMs(filesetId: number, version: number | undefined, durationMs: number) {
	if (!Number.isFinite(durationMs) || durationMs <= 0) return;
	durations.set(audioBlobKey(filesetId, version), durationMs);
}

export function clearAudioBlobs() {
	blobs.clear();
	pending.clear();
	durations.clear();
}

/** Reads the stored file's length without committing it to a playback element. */
export async function getAudioDurationMs(filesetId: number, version?: number): Promise<number | null> {
	const key = audioBlobKey(filesetId, version);
	const cached = durations.get(key);
	if (cached !== undefined) return cached;

	const result = await getAudioBlob(filesetId, version);
	if (!result.ok) return null;

	const url = URL.createObjectURL(result.value);
	try {
		return await new Promise<number | null>((resolve) => {
			const audio = new Audio();
			let settled = false;
			let timeout: ReturnType<typeof setTimeout> | undefined;

			const finish = (value: number | null) => {
				if (settled) return;
				settled = true;
				if (timeout !== undefined) clearTimeout(timeout);
				audio.removeAttribute('src');
				audio.load();
				resolve(value);
			};

			const readDuration = () => {
				const ms = audio.duration * 1000;
				if (!Number.isFinite(ms) || ms <= 0) return false;
				durations.set(key, ms);
				finish(ms);
				return true;
			};

			audio.preload = 'metadata';
			audio.onloadedmetadata = () => {
				if (readDuration()) return;
				// Some WebM files report Infinity until the element seeks.
				audio.ondurationchange = () => readDuration();
				try {
					audio.currentTime = Number.MAX_SAFE_INTEGER;
				} catch {
					finish(null);
				}
			};
			audio.onerror = () => finish(null);
			timeout = setTimeout(() => finish(null), 5000);
			audio.src = url;
		});
	} finally {
		URL.revokeObjectURL(url);
	}
}
