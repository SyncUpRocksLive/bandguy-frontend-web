/**
 * Drum-tab alignment: sparse `{ tick, ms }` anchors stored in `track.configuration` that warp the
 * pattern's musical time onto the recording.
 *
 * Anchors are absolute, so adding or removing one only changes the interpolation inside its two
 * adjacent gaps. Interpolation happens in pattern-millisecond space: the imported tempo map keeps
 * its notated tempo changes, and only the span between two anchors is scaled.
 *
 * Rendering is untouched by all of this. Bar geometry stays uniform; the pattern simply advances
 * faster or slower so the anchored ticks stay on their moments.
 */
import {
	DRUM_PATTERN_MAX_TICK,
	buildDrumBars,
	millisecondsToTick,
	tickToMilliseconds,
	type DrumPattern
} from '@shared/parsers/tracks/DrumTabPattern';

export const DRUM_ALIGNMENT_KEY = 'drumAlignment';
export const DRUM_ALIGNMENT_VERSION = 1;
export const DRUM_ALIGNMENT_MAX_ANCHORS = 64;

/** A musical position in the pattern pinned to an absolute song time. */
export interface DrumAnchor {
	tick: number;
	ms: number;
}

export interface DrumAlignment {
	version: typeof DRUM_ALIGNMENT_VERSION;
	/** Sorted by tick with strictly increasing ms. Build with {@link normaliseAnchors}. */
	anchors: DrumAnchor[];
}

export interface DrumAlignmentRead {
	alignment: DrumAlignment;
	issues: string[];
}

/** A gap in tempo confidence is a miscounted bar, not a badly placed offset. */
export type DrumTempoWarning = 'double' | 'half' | 'mismatch';

export interface DrumAlignmentSegment {
	index: number;
	fromTick: number;
	toTick: number;
	fromMs: number;
	toMs: number;
	bars: number;
	/** Tempo the two anchors imply. */
	bpm: number;
	/** Tempo the pattern's own tempo map implies across the same tick span. */
	notatedBpm: number;
	warning: DrumTempoWarning | null;
}

export interface DrumAlignmentGap {
	fromBar: number;
	toBar: number;
	bars: number;
	fromTick: number;
	toTick: number;
}

/** Perceptual "on the beat" window used by the cue check. */
export const DRUM_CUE_TOLERANCE_MS = 30;

/** A cue marker as the drum editor sees it. Structurally typed so this stays free of track types. */
export interface DrumCueLike {
	id: string;
	name: string;
	timeMs: number;
}

export interface DrumCueOffset {
	id: string;
	name: string;
	timeMs: number;
	tick: number;
	/** 1-based bar containing the cue. */
	bar: number;
	/** 1-based beat inside that bar. */
	beat: number;
	barTick: number;
	barSongMs: number;
	/** Positive when the cue falls after the bar line. */
	offsetMs: number;
	offGrid: boolean;
}

export interface DrumAlignmentCoverage {
	/** Bars between the outermost anchors, or the whole pattern when there are none. */
	maxGapBars: number;
	gaps: DrumAlignmentGap[];
}

export function emptyDrumAlignment(): DrumAlignment {
	return { version: DRUM_ALIGNMENT_VERSION, anchors: [] };
}

export function isAlignmentWarped(alignment: DrumAlignment): boolean {
	return alignment.anchors.length > 0;
}

export function readDrumAlignment(configuration: string | undefined): DrumAlignmentRead {
	const document = configurationObject(configuration);
	if (!(DRUM_ALIGNMENT_KEY in document)) return { alignment: emptyDrumAlignment(), issues: [] };

	const raw = document[DRUM_ALIGNMENT_KEY];
	if (!isRecord(raw)) {
		return { alignment: emptyDrumAlignment(), issues: [`${DRUM_ALIGNMENT_KEY} must be an object.`] };
	}

	if (raw.version !== DRUM_ALIGNMENT_VERSION) {
		return {
			alignment: emptyDrumAlignment(),
			issues: [`Unsupported ${DRUM_ALIGNMENT_KEY} version ${String(raw.version)}.`]
		};
	}

	const normalised = normaliseAnchors(raw.anchors);
	return {
		alignment: { version: DRUM_ALIGNMENT_VERSION, anchors: normalised.anchors },
		issues: normalised.issues
	};
}

/** Keeps unrelated configuration keys (tags, provenance) intact. An empty alignment is removed. */
export function writeDrumAlignment(
	configuration: string | undefined,
	alignment: DrumAlignment
): string {
	const document = configurationObject(configuration);
	const { anchors } = normaliseAnchors(alignment.anchors);

	if (anchors.length === 0) delete document[DRUM_ALIGNMENT_KEY];
	else document[DRUM_ALIGNMENT_KEY] = { version: DRUM_ALIGNMENT_VERSION, anchors };

	return JSON.stringify(document);
}

/**
 * Sorts, de-duplicates and drops anchors that would make the mapping non-invertible. Every drop is
 * reported so a corrupted configuration degrades with a warning instead of a broken grid.
 */
export function normaliseAnchors(raw: unknown): { anchors: DrumAnchor[]; issues: string[] } {
	const issues: string[] = [];
	if (!Array.isArray(raw)) {
		return { anchors: [], issues: raw === undefined ? [] : ['drumAlignment.anchors must be an array.'] };
	}

	const parsed: DrumAnchor[] = [];
	for (const [index, entry] of raw.entries()) {
		if (!isRecord(entry)) {
			issues.push(`Anchor ${index} is not an object.`);
			continue;
		}

		const tick = entry.tick;
		const ms = entry.ms;
		if (!isFiniteInteger(tick) || tick < 0 || tick > DRUM_PATTERN_MAX_TICK) {
			issues.push(`Anchor ${index} has an unusable tick.`);
			continue;
		}
		if (!isFiniteInteger(ms) || ms < 0) {
			issues.push(`Anchor ${index} has an unusable time.`);
			continue;
		}

		parsed.push({ tick, ms });
	}

	parsed.sort((left, right) => left.tick - right.tick);

	const anchors: DrumAnchor[] = [];
	for (const anchor of parsed) {
		const previous = anchors[anchors.length - 1];
		if (previous && previous.tick === anchor.tick) {
			issues.push(`Anchor at tick ${anchor.tick} appears twice; the first one is kept.`);
			continue;
		}
		if (previous && previous.ms >= anchor.ms) {
			issues.push(`Anchor at tick ${anchor.tick} is not later than the previous one and was dropped.`);
			continue;
		}

		if (anchors.length >= DRUM_ALIGNMENT_MAX_ANCHORS) {
			issues.push(`Only ${DRUM_ALIGNMENT_MAX_ANCHORS} anchors are kept.`);
			break;
		}

		anchors.push(anchor);
	}

	return { anchors, issues };
}

/** Adds an anchor, replacing any existing anchor on the same tick. */
export function upsertAnchor(alignment: DrumAlignment, tick: number, ms: number): DrumAlignment {
	const anchors = alignment.anchors.filter((anchor) => anchor.tick !== tick);
	anchors.push({ tick, ms });
	return { version: DRUM_ALIGNMENT_VERSION, anchors: normaliseAnchors(anchors).anchors };
}

export function removeAnchor(alignment: DrumAlignment, tick: number): DrumAlignment {
	return {
		version: DRUM_ALIGNMENT_VERSION,
		anchors: normaliseAnchors(alignment.anchors.filter((anchor) => anchor.tick !== tick)).anchors
	};
}

/**
 * Nudging stops at 0 and at the neighbouring anchors instead of pushing an anchor out of order,
 * which normalisation would otherwise drop silently.
 */
export function nudgeAnchor(alignment: DrumAlignment, tick: number, deltaMs: number): DrumAlignment {
	const index = alignment.anchors.findIndex((candidate) => candidate.tick === tick);
	if (index < 0) return alignment;

	const previous = alignment.anchors[index - 1];
	const next = alignment.anchors[index + 1];
	const lowest = previous ? previous.ms + 1 : 0;
	const highest = next ? next.ms - 1 : Number.MAX_SAFE_INTEGER;
	const ms = Math.min(Math.max(alignment.anchors[index].ms + deltaMs, lowest), highest);
	if (ms === alignment.anchors[index].ms) return alignment;

	return {
		version: DRUM_ALIGNMENT_VERSION,
		anchors: normaliseAnchors(
			alignment.anchors.map((candidate) =>
				candidate.tick === tick ? { tick, ms } : candidate
			)
		).anchors
	};
}

/**
 * Pattern tick to song milliseconds.
 *
 * No anchors means the pattern tempo map is used unchanged. One anchor is a translation; two or
 * more are piecewise-linear in pattern time, extrapolated with the outermost segment's slope.
 *
 * Song time is not clamped at zero: an anchor placed after the pattern start makes the lead-in
 * negative, and clamping would compress it and break the inverse. Callers that need a seek
 * position clamp it themselves.
 */
export function tickToSongMs(pattern: DrumPattern, alignment: DrumAlignment, tick: number): number {
	const target = Math.max(0, tick);
	const { anchors } = alignment;
	if (anchors.length === 0) return tickToMilliseconds(pattern, target);

	const patternMs = tickToMilliseconds(pattern, target);
	const points = alignmentPoints(pattern, anchors);

	if (points.length === 1) return patternMs - points[0].patternMs + points[0].ms;

	return interpolate(points, patternMs, (point) => point.patternMs, (point) => point.ms);
}

/** Song milliseconds to pattern tick. Inverse of {@link tickToSongMs}. */
export function songMsToTick(pattern: DrumPattern, alignment: DrumAlignment, ms: number): number {
	const target = Math.max(0, ms);
	const { anchors } = alignment;
	if (anchors.length === 0) return millisecondsToTick(pattern, target);

	const points = alignmentPoints(pattern, anchors);

	if (points.length === 1) {
		const patternMs = target - points[0].ms + points[0].patternMs;
		return Math.max(0, millisecondsToTick(pattern, patternMs));
	}

	const patternMs = interpolate(points, target, (point) => point.ms, (point) => point.patternMs);
	return Math.max(0, millisecondsToTick(pattern, patternMs));
}

/** Nearest bar downbeat, used when an anchor or a cue is placed by ear. */
export function nearestBarDownbeatTick(pattern: DrumPattern, tick: number): number {
	const bars = buildDrumBars(pattern);
	if (bars.length === 0) return 0;

	let best = bars[0].startTick;
	for (const bar of bars) {
		if (Math.abs(bar.startTick - tick) < Math.abs(best - tick)) best = bar.startTick;
	}
	return best;
}

/** Nearest beat (quarter note) tick. */
export function nearestBeatTick(pattern: DrumPattern, tick: number): number {
	const step = Math.max(1, pattern.ppq);
	const bars = buildDrumBars(pattern);
	const endTick = bars.length > 0 ? bars[bars.length - 1].endTick : 0;
	const snapped = Math.round(Math.max(0, tick) / step) * step;
	return Math.min(snapped, Math.max(0, endTick - step));
}

/** Bar number (1-based) containing a tick, for the anchor table. */
export function barNumberAtTick(pattern: DrumPattern, tick: number): number {
	const bars = buildDrumBars(pattern);
	let index = 0;
	for (const bar of bars) {
		if (bar.startTick > tick) break;
		index = bar.index;
	}
	return index + 1;
}

/**
 * Implied tempo per anchor pair, compared against the pattern's own tempo across the same span.
 * A ratio near 2 or 0.5 is the signature of a miscounted bar, so those are called out by name.
 */
export function alignmentSegments(
	pattern: DrumPattern,
	alignment: DrumAlignment
): DrumAlignmentSegment[] {
	const { anchors } = alignment;
	const segments: DrumAlignmentSegment[] = [];

	for (let index = 1; index < anchors.length; index += 1) {
		const from = anchors[index - 1];
		const to = anchors[index];
		const tickSpan = to.tick - from.tick;
		const msSpan = to.ms - from.ms;
		if (tickSpan <= 0 || msSpan <= 0) continue;

		const notatedSpanMs =
			tickToMilliseconds(pattern, to.tick) - tickToMilliseconds(pattern, from.tick);
		const bpm = (tickSpan * 60_000) / (pattern.ppq * msSpan);
		const notatedBpm =
			notatedSpanMs > 0
				? (tickSpan * 60_000) / (pattern.ppq * notatedSpanMs)
				: bpm;

		segments.push({
			index: segments.length,
			fromTick: from.tick,
			toTick: to.tick,
			fromMs: from.ms,
			toMs: to.ms,
			bars: barNumberAtTick(pattern, to.tick) - barNumberAtTick(pattern, from.tick),
			bpm,
			notatedBpm,
			warning: tempoWarning(bpm, notatedBpm)
		});
	}

	return segments;
}

/** 1-based bar and beat containing a tick, for the anchor and cue tables. */
export function barBeatAtTick(pattern: DrumPattern, tick: number): { bar: number; beat: number } {
	const bars = buildDrumBars(pattern);
	if (bars.length === 0) return { bar: 1, beat: 1 };

	const bar = bars[barNumberAtTick(pattern, tick) - 1] ?? bars[0];
	return {
		bar: bar.index + 1,
		beat: Math.floor((tick - bar.startTick) / Math.max(1, pattern.ppq)) + 1
	};
}

/**
 * How far each cue sits from its bar line. Advisory only: alignment moves the drums, never the cue.
 */
export function analyseCues(
	pattern: DrumPattern,
	alignment: DrumAlignment,
	cues: readonly DrumCueLike[]
): DrumCueOffset[] {
	const bars = buildDrumBars(pattern);
	if (bars.length === 0) return [];

	return cues.map((cue) => {
		const tick = songMsToTick(pattern, alignment, cue.timeMs);
		const bar = bars[barNumberAtTick(pattern, tick) - 1] ?? bars[0];
		const { beat } = barBeatAtTick(pattern, tick);
		const barSongMs = tickToSongMs(pattern, alignment, bar.startTick);
		const offsetMs = cue.timeMs - barSongMs;

		return {
			id: cue.id,
			name: cue.name,
			timeMs: cue.timeMs,
			tick,
			bar: bar.index + 1,
			beat,
			barTick: bar.startTick,
			barSongMs,
			offsetMs,
			offGrid: Math.abs(offsetMs) > DRUM_CUE_TOLERANCE_MS
		};
	});
}

/** Where the pattern has no anchor nearby, so drift has nothing to correct it. */
export function alignmentCoverage(
	pattern: DrumPattern,
	alignment: DrumAlignment
): DrumAlignmentCoverage {
	const bars = buildDrumBars(pattern);
	if (bars.length === 0) return { maxGapBars: 0, gaps: [] };

	const endTick = bars[bars.length - 1].endTick;
	const ticks: number[] = [0];
	for (const anchor of alignment.anchors) {
		if (anchor.tick > 0 && anchor.tick < endTick && anchor.tick > ticks[ticks.length - 1]) {
			ticks.push(anchor.tick);
		}
	}
	ticks.push(endTick);

	const gaps: DrumAlignmentGap[] = [];
	for (let index = 1; index < ticks.length; index += 1) {
		const fromBar = barNumberAtTick(pattern, ticks[index - 1]);
		const toBar = barNumberAtTick(pattern, ticks[index]);
		if (toBar - fromBar > 0) {
			gaps.push({
				fromBar,
				toBar,
				bars: toBar - fromBar,
				fromTick: ticks[index - 1],
				toTick: ticks[index]
			});
		}
	}

	gaps.sort((left, right) => right.bars - left.bars);
	return { maxGapBars: gaps[0]?.bars ?? 0, gaps };
}

/** Midpoint of the largest gap, snapped to a bar downbeat. The next place worth checking. */
export function suggestNextAnchorTick(
	pattern: DrumPattern,
	alignment: DrumAlignment
): number | null {
	const coverage = alignmentCoverage(pattern, alignment);
	const gap = coverage.gaps[0];
	if (!gap) return null;

	const middle = nearestBarDownbeatTick(pattern, (gap.fromTick + gap.toTick) / 2);
	return middle > gap.fromTick && middle < gap.toTick ? middle : null;
}

function tempoWarning(bpm: number, notatedBpm: number): DrumTempoWarning | null {
	if (!(notatedBpm > 0) || !(bpm > 0)) return null;

	const ratio = bpm / notatedBpm;
	if (Math.abs(ratio - 0.5) <= 0.08) return 'half';
	if (Math.abs(ratio - 2) <= 0.2) return 'double';
	if (Math.abs(ratio - 1) > 0.15) return 'mismatch';
	return null;
}

interface AlignmentPoint {
	tick: number;
	patternMs: number;
	ms: number;
}

function alignmentPoints(pattern: DrumPattern, anchors: DrumAnchor[]): AlignmentPoint[] {
	return anchors.map((anchor) => ({
		tick: anchor.tick,
		patternMs: tickToMilliseconds(pattern, anchor.tick),
		ms: anchor.ms
	}));
}

/** Piecewise-linear interpolation in the `x` space, extrapolating with the outer segments. */
function interpolate<T>(
	points: T[],
	value: number,
	toX: (point: T) => number,
	toY: (point: T) => number
): number {
	if (points.length === 1) return toY(points[0]);

	let index = points.length - 2;
	for (let cursor = 0; cursor < points.length - 1; cursor += 1) {
		if (value <= toX(points[cursor + 1])) {
			index = cursor;
			break;
		}
	}

	const left = points[index];
	const right = points[index + 1];
	const spanX = toX(right) - toX(left);
	if (spanX === 0) return toY(left);

	return toY(left) + ((value - toX(left)) / spanX) * (toY(right) - toY(left));
}

function configurationObject(raw: string | undefined): Record<string, unknown> {
	if (!raw) return {};

	try {
		const parsed: unknown = JSON.parse(raw);
		return isRecord(parsed) ? parsed : {};
	} catch {
		return {};
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteInteger(value: unknown): value is number {
	return typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value);
}
