/**
 * How a setlist moves from one song to the next, stored as the setlist's `configuration` JSONB. Pacing is a
 * property of the setlist, not of the songs: the same song can follow a count-in in one set and a break in
 * another.
 *
 * A gap has two independent parts: an optional break (hold playback until the host continues) and how the next
 * song starts (counted in, or straight in). A break has no length - it lasts as long as the band needs.
 */

export type SetlistStart = 'immediate' | 'count-in';

export interface SetlistTransition {
	/** 0 is the gap before the first song, 1 is "between song 1 and song 2", and so on. */
	afterPosition: number;
	/** Hold playback at the gap until the host starts the next song. Never allowed before the first song. */
	break: boolean;
	/** How the next song begins once the gap is over. */
	start: SetlistStart;
	/** count-in: beats before the next song starts. */
	beats?: number;
	/** count-in: tempo of the count-in, which need not match the song. */
	bpm?: number;
	/** Shown during the break, for example "Tune down". */
	label?: string;
}

export interface SetlistConfiguration {
	transitions: SetlistTransition[];
}

/** Gap before the first song: only the start of the set is configurable there. */
export const FIRST_SONG_POSITION = 0;

export const DEFAULT_COUNT_IN_BEATS = 4;
export const DEFAULT_COUNT_IN_BPM = 120;

export const MIN_COUNT_IN_BEATS = 1;
export const MAX_COUNT_IN_BEATS = 16;
export const MIN_COUNT_IN_BPM = 30;
export const MAX_COUNT_IN_BPM = 300;
export const MAX_LABEL_LENGTH = 40;
export const MAX_TRANSITIONS = 200;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(value)));

export function defaultTransition(afterPosition: number): SetlistTransition {
	return { afterPosition, break: false, start: 'immediate' };
}

/** A gap that matches the default is not stored: the absence of a transition already means "just go". */
export function isDefaultTransition(transition: SetlistTransition): boolean {
	return !transition.break && transition.start === 'immediate';
}

/** Tolerant read: unknown shapes, out-of-range numbers and partial rows never throw. */
export function parseSetlistConfiguration(raw?: string | null): SetlistConfiguration {
	if (!raw) return { transitions: [] };

	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return { transitions: [] };
	}

	if (!parsed || typeof parsed !== 'object') return { transitions: [] };
	const transitions = (parsed as { transitions?: unknown }).transitions;
	if (!Array.isArray(transitions)) return { transitions: [] };

	const cleaned = transitions
		.filter((entry): entry is Record<string, unknown> => !!entry && typeof entry === 'object')
		.map(normalizeTransition)
		.filter((entry): entry is SetlistTransition => entry !== null)
		.slice(0, MAX_TRANSITIONS);

	return { transitions: cleaned };
}

function normalizeTransition(entry: Record<string, unknown>): SetlistTransition | null {
	if (typeof entry.afterPosition !== 'number') return null;

	const afterPosition = Math.round(entry.afterPosition);
	if (afterPosition < FIRST_SONG_POSITION || afterPosition > MAX_TRANSITIONS) return null;

	// Earlier rows stored a single `kind`; accept it so existing setlists keep their pacing.
	const legacy = typeof entry.kind === 'string' ? entry.kind : undefined;
	const start = entry.start === 'count-in' || legacy === 'count-in' ? 'count-in' : 'immediate';
	const hold = entry.break === true || legacy === 'break';

	const breakAtStart = afterPosition === FIRST_SONG_POSITION ? false : hold;
	const label = typeof entry.label === 'string' ? entry.label.trim().slice(0, MAX_LABEL_LENGTH) : '';

	const transition: SetlistTransition = {
		afterPosition,
		break: breakAtStart,
		start,
		...(label && breakAtStart ? { label } : {})
	};

	if (start === 'count-in') {
		const beats = typeof entry.beats === 'number' ? entry.beats : DEFAULT_COUNT_IN_BEATS;
		const bpm = typeof entry.bpm === 'number' ? entry.bpm : DEFAULT_COUNT_IN_BPM;
		transition.beats = clamp(beats, MIN_COUNT_IN_BEATS, MAX_COUNT_IN_BEATS);
		transition.bpm = clamp(bpm, MIN_COUNT_IN_BPM, MAX_COUNT_IN_BPM);
	}

	return transition;
}

/**
 * Drops entries for gaps that no longer exist, collapses duplicates and removes defaults, so a setlist that loses
 * songs cannot carry stale pacing.
 */
export function normalizeSetlistConfiguration(configuration: SetlistConfiguration, songCount: number): SetlistConfiguration {
	const byPosition = new Map<number, SetlistTransition>();
	const lastGap = Math.max(FIRST_SONG_POSITION, songCount - 1);

	for (const transition of configuration.transitions) {
		if (transition.afterPosition < FIRST_SONG_POSITION || transition.afterPosition > lastGap) continue;
		if (isDefaultTransition(transition)) {
			byPosition.delete(transition.afterPosition);
			continue;
		}
		byPosition.set(transition.afterPosition, transition);
	}

	return { transitions: [...byPosition.values()].sort((a, b) => a.afterPosition - b.afterPosition) };
}

export function serializeSetlistConfiguration(configuration: SetlistConfiguration): string | null {
	const transitions = normalizeSetlistConfiguration(configuration, Number.MAX_SAFE_INTEGER).transitions;
	return transitions.length === 0 ? null : JSON.stringify({ transitions });
}

/** The gap before song `position`; a default gap when nothing was configured. */
export function transitionAfter(configuration: SetlistConfiguration, position: number): SetlistTransition {
	return configuration.transitions.find((transition) => transition.afterPosition === position)
		?? defaultTransition(position);
}

/**
 * How the song itself begins. Deliberately independent of `break`: a gap can hold for a break and still count in
 * when it is resumed, so the break is checked separately by the caller.
 */
export type StartAction = 'play' | 'count-in';

export function startAction(gap: SetlistTransition): StartAction {
	return gap.start === 'count-in' ? 'count-in' : 'play';
}

export function countInDurationMs(transition: SetlistTransition): number {
	if (transition.start !== 'count-in') return 0;
	const bpm = transition.bpm ?? DEFAULT_COUNT_IN_BPM;
	const beats = transition.beats ?? DEFAULT_COUNT_IN_BEATS;
	return Math.round((beats * 60_000) / bpm);
}

export function describeTransition(transition: SetlistTransition): string {
	const start = transition.start === 'count-in'
		? `${transition.beats ?? DEFAULT_COUNT_IN_BEATS} count`
		: 'straight in';
	return transition.break ? `break, then ${start}` : start;
}
