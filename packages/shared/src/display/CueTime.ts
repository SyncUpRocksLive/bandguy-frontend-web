export const MS_PER_SECOND = 1000;
export const MS_PER_MINUTE = 60_000;

export type CueTimeField = 'minutes' | 'seconds' | 'milliseconds';

export interface CueTimeParts {
	minutes: number;
	seconds: number;
	milliseconds: number;
}

const FIELD_UNIT_MS: Record<CueTimeField, number> = {
	minutes: MS_PER_MINUTE,
	seconds: MS_PER_SECOND,
	milliseconds: 1
};

export function clampTimeMs(ms: number, maxMs: number): number {
	const value = Number.isFinite(ms) ? Math.round(ms) : 0;
	return Math.min(Math.max(0, value), Math.max(0, Math.round(maxMs)));
}

export function splitTimeMs(ms: number): CueTimeParts {
	const total = Number.isFinite(ms) ? Math.max(0, Math.round(ms)) : 0;
	return {
		minutes: Math.floor(total / MS_PER_MINUTE),
		seconds: Math.floor((total % MS_PER_MINUTE) / MS_PER_SECOND),
		milliseconds: total % MS_PER_SECOND
	};
}

export function joinTimeParts(parts: CueTimeParts): number {
	return parts.minutes * MS_PER_MINUTE + parts.seconds * MS_PER_SECOND + parts.milliseconds;
}

/**
 * Replaces one field, letting a typed value carry into the fields above it
 * (e.g. seconds 75 -> one extra minute), then clamps to the song duration.
 */
export function withFieldValue(
	ms: number,
	field: CueTimeField,
	value: number,
	maxMs: number
): number {
	const parts = splitTimeMs(ms);
	const next: CueTimeParts = {
		...parts,
		[field]: Number.isFinite(value) ? Math.max(0, Math.round(value)) : parts[field]
	};
	return clampTimeMs(joinTimeParts(next), maxMs);
}

/** Steps one field by whole units; wrap-around is handled by the split (59s + 1s -> 1m 0s). */
export function stepTimeField(
	ms: number,
	field: CueTimeField,
	steps: number,
	maxMs: number
): number {
	return clampTimeMs(ms + steps * FIELD_UNIT_MS[field], maxMs);
}

/** `M:SS.cc`, matching the timeline position display. */
export function formatPosition(timeMs: number): string {
	const total = Math.max(0, timeMs);
	const minutes = Math.floor(total / MS_PER_MINUTE);
	const seconds = Math.floor((total % MS_PER_MINUTE) / MS_PER_SECOND);
	const centiseconds = Math.floor((total % MS_PER_SECOND) / 10);

	return `${minutes}:${String(seconds).padStart(2, '0')}.${String(centiseconds).padStart(2, '0')}`;
}
