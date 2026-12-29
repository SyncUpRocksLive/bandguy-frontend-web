import type { CueMarker } from '@shared/parsers/tracks/MarkerCueTrack';

export interface CueLineState {
	lineIndex: number;
	/** 1 at the start of the preroll window, 0 at the cue time; null when nothing is prerolling. */
	prerollFraction: number | null;
}

/**
 * Current static lyric line and preroll progress.
 * Unmapped cues keep the previous line; before the first mapped cue, the first line is shown.
 */
export function cueLineStateAt(
	cueMarkers: Pick<CueMarker, 'id' | 'timeMs'>[],
	cueLines: Record<string, number>,
	lineCount: number,
	positionMs: number,
	cuePrerollMs: Record<string, number> = {}
): CueLineState {
	if (lineCount <= 0) return { lineIndex: 0, prerollFraction: null };

	let lineNumber = 0;
	let active: { timeMs: number; startMs: number; prerollMs: number } | null = null;
	for (const cue of [...cueMarkers].sort((left, right) => left.timeMs - right.timeMs)) {
		const prerollMs = cuePrerollMs[cue.id] ?? 0;
		const startMs = Math.max(0, cue.timeMs - prerollMs);
		if (startMs > positionMs) break;

		const mapped = cueLines[cue.id];
		if (mapped && mapped >= 1) {
			lineNumber = mapped;
			active = { timeMs: cue.timeMs, startMs, prerollMs };
		}
	}

	const lineIndex = lineNumber < 1 ? 0 : Math.min(lineNumber, lineCount) - 1;
	if (!active || active.prerollMs <= 0 || positionMs >= active.timeMs) {
		return { lineIndex, prerollFraction: null };
	}

	const windowMs = active.timeMs - active.startMs;
	if (windowMs <= 0) return { lineIndex, prerollFraction: null };

	return {
		lineIndex,
		prerollFraction: Math.min(1, Math.max(0, (active.timeMs - positionMs) / windowMs))
	};
}

export function cueLineIndexAt(
	cueMarkers: Pick<CueMarker, 'id' | 'timeMs'>[],
	cueLines: Record<string, number>,
	lineCount: number,
	positionMs: number,
	cuePrerollMs: Record<string, number> = {}
): number {
	return cueLineStateAt(cueMarkers, cueLines, lineCount, positionMs, cuePrerollMs).lineIndex;
}
