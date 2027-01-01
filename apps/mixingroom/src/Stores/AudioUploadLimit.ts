/**
 * Effective audio upload cap for this account.
 *
 * The API re-encodes to Opus at the tier bitrate, so the upload cap and the stored byte counts are unrelated
 * numbers. This only answers "how many bytes may I send", which the API enforces per tier.
 */
import { getPlan } from '@shared/services/syncuprocks/musician/Api';
import { AUDIO_UPLOAD_TRANSPORT_MAX_BYTES } from '@shared/parsers/tracks/AudioTrack';

const CACHE_TTL_MS = 60_000;

let cachedMaxBytes: number | null = null;
let cachedAtMs = 0;

export async function audioUploadMaxBytes(): Promise<number> {
	if (cachedMaxBytes !== null && Date.now() - cachedAtMs < CACHE_TTL_MS) return cachedMaxBytes;

	const plan = await getPlan();
	cachedMaxBytes = plan.ok
		? Math.min(plan.value.limits.audioUploadMegabytes * 1024 * 1024, AUDIO_UPLOAD_TRANSPORT_MAX_BYTES)
		: AUDIO_UPLOAD_TRANSPORT_MAX_BYTES;
	cachedAtMs = Date.now();

	return cachedMaxBytes;
}

export function toMegabytes(bytes: number): number {
	return Math.round(bytes / (1024 * 1024));
}
