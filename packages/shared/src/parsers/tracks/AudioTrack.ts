/**
 * Client-side pre-check for an audio track upload.
 *
 * This is UX, not security: the API re-encodes the file to Opus/WebM and is the authority. Failing fast here
 * keeps a phone from uploading 5 MB only to be rejected.
 */

export const AUDIO_TRACK_FORMAT = 'Audio';
// Mirrors the API transport cap (AudioLimits.MaxUploadBytes). Per-tier caps are lower and are enforced
// by the API; callers that know the plan pass the effective cap to scanAudioFile.
export const AUDIO_UPLOAD_TRANSPORT_MAX_BYTES = 30 * 1024 * 1024;
export const AUDIO_MAX_DURATION_SECONDS = 600;
export const AUDIO_ACCEPT = '.mp3,.ogg,.webm,audio/mpeg,audio/ogg,audio/webm,video/webm';
export const AUDIO_STORED_LABEL = 'Opus / WebM';

export function isAudioTrack(track: { format?: string | null }): boolean {
	return (track.format ?? '').toLowerCase() === AUDIO_TRACK_FORMAT.toLowerCase();
}

export type AudioScanResult =
	| { ok: true; durationSeconds: number }
	| { ok: false; error: string };

export type ProgressCallback = (percent: number) => void;
export type AudioUploadProgress = (label: string, percent: number) => void;

export async function scanAudioFile(
	file: File,
	onProgress?: ProgressCallback,
	maxBytes: number = AUDIO_UPLOAD_TRANSPORT_MAX_BYTES
): Promise<AudioScanResult> {
	if (file.size === 0) return { ok: false, error: 'The file is empty.' };
	if (file.size > maxBytes)
		return { ok: false, error: `Audio files are limited to ${Math.round(maxBytes / (1024 * 1024))} MB.` };

	onProgress?.(10);

	let bytes: ArrayBuffer;
	try {
		bytes = await file.arrayBuffer();
	} catch {
		return { ok: false, error: 'The file could not be read.' };
	}

	onProgress?.(30);

	const header = new Uint8Array(bytes.slice(0, Math.min(12, bytes.byteLength)));
	const isOgg = header.length >= 4 && header[0] === 0x4f && header[1] === 0x67 && header[2] === 0x67 && header[3] === 0x53;
	const isId3 = header.length >= 3 && header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33;
	const isMp3Frame = header.length >= 2 && header[0] === 0xff && (header[1] & 0xe0) === 0xe0;
	// EBML header: WebM, i.e. a file this app already produced.
	const isWebm = header.length >= 4 && header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3;
	if (!isOgg && !isId3 && !isMp3Frame && !isWebm)
		return { ok: false, error: 'Only mp3, ogg and webm audio files are supported.' };

	onProgress?.(45);

	const context = new AudioContext();
	try {
		const durationSeconds = await decodeDuration(context, bytes);
		if (!Number.isFinite(durationSeconds) || durationSeconds <= 0)
			return { ok: false, error: 'The file has no readable audio.' };
		if (durationSeconds > AUDIO_MAX_DURATION_SECONDS)
			return { ok: false, error: `Audio is longer than ${AUDIO_MAX_DURATION_SECONDS / 60} minutes.` };

		onProgress?.(100);
		return { ok: true, durationSeconds };
	} catch {
		return { ok: false, error: 'The file could not be decoded as audio.' };
	} finally {
		void context.close();
	}
}

function decodeDuration(context: AudioContext, bytes: ArrayBuffer): Promise<number> {
	// decodeAudioData detaches the buffer, so hand it a copy - the caller keeps the original for upload.
	const copy = bytes.slice(0);

	return new Promise<number>((resolve, reject) => {
		const promise = context.decodeAudioData(copy, (buffer) => resolve(buffer.duration), (error) => reject(error));
		if (promise) promise.then((buffer) => resolve(buffer.duration), reject);
	});
}
