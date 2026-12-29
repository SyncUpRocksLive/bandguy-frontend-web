import type { Track } from '@shared/services/syncuprocks/musician/Types';

export const STATIC_TEXT_FORMATS = new Set(['TEXT', 'TAB']);

export function isStaticTextTrack(track: Pick<Track, 'format'>): boolean {
	return STATIC_TEXT_FORMATS.has((track.format ?? '').toUpperCase());
}

export interface TextTrackConfig {
	cueLines?: Record<string, number>;
	cuePrerollMs?: Record<string, number>;
	/** How many lines the jam view shows for this track. */
	displayRows?: number;
	[key: string]: unknown;
}

/** The cue-list UI caps preroll at 10.9 seconds. */
export const MAX_CUE_PREROLL_MS = 10_900;
export const DEFAULT_DISPLAY_ROWS = 6;
export const MAX_DISPLAY_ROWS = 20;

export function readTextTrackConfiguration(raw: string | undefined): TextTrackConfig {
	if (!raw) return {};

	try {
		const parsed: unknown = JSON.parse(raw);
		return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
			? (parsed as TextTrackConfig)
			: {};
	} catch {
		return {};
	}
}

/** Cue marker id -> 1-based lyric line number. Invalid entries are ignored. */
export function readCueLines(config: TextTrackConfig): Record<string, number> {
	const lines: Record<string, number> = {};
	for (const [cueId, value] of Object.entries(config.cueLines ?? {})) {
		if (typeof value === 'number' && Number.isInteger(value) && value >= 1) lines[cueId] = value;
	}
	return lines;
}

export function readDisplayRows(config: TextTrackConfig): number {
	const value = config.displayRows;
	return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_DISPLAY_ROWS
		? value
		: DEFAULT_DISPLAY_ROWS;
}

/** Cue marker id -> preroll in milliseconds. Missing/invalid entries mean no preroll. */
export function readCuePrerollMs(config: TextTrackConfig): Record<string, number> {
	const prerolls: Record<string, number> = {};
	for (const [cueId, value] of Object.entries(config.cuePrerollMs ?? {})) {
		if (typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= MAX_CUE_PREROLL_MS) {
			prerolls[cueId] = value;
		}
	}
	return prerolls;
}
