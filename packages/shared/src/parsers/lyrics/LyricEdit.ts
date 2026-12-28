import type { ChordEvent, Line, Lyric, Word } from './Lyrics';
import { LyricFormatVersion } from './Lyrics';
import { stripLrcTokens } from './LrcGrammar';

const DEFAULT_LINE_MS = 3000;
const CHORD_STACK_MS = 500;
const LINE_INSERT_GAP_MS = 5000;

export function cloneLyric(lyric: Lyric): Lyric {
	return JSON.parse(JSON.stringify(lyric)) as Lyric;
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(Math.max(value, min), Math.max(min, max));
}

function lineEndTime(line: Line, next: Line | undefined, endTimeMs: number | undefined): number {
	const lastEvent = Math.max(
		line.time,
		...(line.words ?? []).map((word) => word.time),
		...(line.chords ?? []).map((chord) => chord.time)
	);

	if (next) return next.time;
	if (endTimeMs !== undefined && endTimeMs > line.time) return endTimeMs;
	return lastEvent + DEFAULT_LINE_MS;
}

/** Recomputes line/word durations and the lyric type after an edit. */
export function recomputeDurations(lyric: Lyric, endTimeMs?: number): Lyric {
	const lines = lyric.lines;

	for (let index = 0; index < lines.length; index += 1) {
		const line = lines[index];
		const end = lineEndTime(line, lines[index + 1], endTimeMs);
		line.duration = Math.max(0, end - line.time);

		const words = line.words ?? [];
		const chordTimes = (line.chords ?? []).map((chord) => chord.time);

		for (let wordIndex = 0; wordIndex < words.length; wordIndex += 1) {
			const word = words[wordIndex];
			let wordEnd = wordIndex + 1 < words.length ? words[wordIndex + 1].time : end;
			for (const chordTime of chordTimes) {
				if (chordTime > word.time && chordTime < wordEnd) wordEnd = chordTime;
			}
			word.duration = Math.max(0, wordEnd - word.time);
		}
	}

	const last = lines[lines.length - 1];
	lyric.duration = last ? last.time + last.duration : 0;
	lyric.type = lines.some((line) => (line.chords?.length ?? 0) > 0)
		? LyricFormatVersion.Chords
		: lines.some((line) => (line.words?.length ?? 0) > 0)
			? LyricFormatVersion.Extended
			: LyricFormatVersion.Basic;

	return lyric;
}

function splitWords(text: string, start: number, end: number, existing?: Word[]): Word[] | undefined {
	const tokens = text.match(/\S+\s*/g);
	if (!tokens || tokens.length === 0) return undefined;

	const sameShape = existing?.length === tokens.length;
	const span = Math.max(1, end - start);

	return tokens.map((token, index) => ({
		text: token,
		time: sameShape ? existing[index].time : Math.round(start + (span * index) / tokens.length),
		duration: 0
	}));
}

function singleLineText(text: string): string {
	return stripLrcTokens(text).replace(/\r\n?|\n/g, ' ').trim();
}

function lineFromText(time: number, text: string, end: number): Line {
	const trimmed = singleLineText(text);
	const words = splitWords(trimmed, time, Math.max(end, time + 1));
	return {
		time,
		duration: Math.max(0, end - time),
		text: trimmed,
		...(words ? { words } : {})
	};
}

function shiftLineEvents(line: Line, delta: number, minTime: number, maxTime: number) {
	if (delta === 0) return;

	const shift = (time: number) => clamp(time + delta, minTime, maxTime);
	for (const word of line.words ?? []) word.time = shift(word.time);
	for (const chord of line.chords ?? []) chord.time = shift(chord.time);
	line.chords?.sort((left, right) => left.time - right.time);
}

/** Turns plain text into line-timed lyrics. Line `i` starts at `durationMs * i / lineCount`. */
export function fromPlainText(text: string, durationMs: number): Lyric {
	const sourceLines = text
		.split('\n')
		.map((line) => stripLrcTokens(line).trim())
		.filter((line) => line.length > 0);

	const count = sourceLines.length;
	const requested = durationMs > 0 ? durationMs : count * DEFAULT_LINE_MS;
	// Keep at least 10ms between lines so `formatLrcTime` cannot collapse two times together.
	const total = count > 0 ? Math.max(requested, count * 10) : requested;

	const lyric: Lyric = {
		type: LyricFormatVersion.Basic,
		duration: total,
		lines: sourceLines.map((line, index) => ({
			time: count > 0 ? Math.round((total * index) / count) : 0,
			duration: 0,
			text: line
		}))
	};

	return recomputeDurations(lyric, total);
}

/** Adds word segments to line-timed lyrics so the rich editor can time individual words. */
export function ensureWords(lyric: Lyric, endTimeMs?: number): Lyric {
	const next = cloneLyric(lyric);

	for (let index = 0; index < next.lines.length; index += 1) {
		const line = next.lines[index];
		if (!line.text.trim() || line.words?.length) continue;

		const end = next.lines[index + 1]?.time ?? (endTimeMs !== undefined && endTimeMs > line.time
			? endTimeMs
			: line.time + Math.max(line.duration, DEFAULT_LINE_MS));
		if (end <= line.time) continue;
		line.words = splitWords(line.text, line.time, end);
	}

	return recomputeDurations(next, endTimeMs);
}

export function setLineTime(lyric: Lyric, index: number, timeMs: number, endTimeMs?: number): Lyric {
	const next = cloneLyric(lyric);
	const line = next.lines[index];
	if (!line) return next;

	const previousTime = index > 0 ? next.lines[index - 1].time : 0;
	const nextTime = next.lines[index + 1]?.time ?? (endTimeMs ?? Number.MAX_SAFE_INTEGER);
	const target = clamp(Math.round(timeMs), previousTime, nextTime);
	const delta = target - line.time;

	line.time = target;
	shiftLineEvents(line, delta, target, nextTime);
	return recomputeDurations(next, endTimeMs);
}

export function setWordTime(lyric: Lyric, lineIndex: number, wordIndex: number, timeMs: number, endTimeMs?: number): Lyric {
	const next = cloneLyric(lyric);
	const line = next.lines[lineIndex];
	const word = line?.words?.[wordIndex];
	if (!line || !word) return next;

	const previousTime = wordIndex > 0 ? line.words![wordIndex - 1].time : line.time;
	const nextTime = wordIndex + 1 < line.words!.length
		? line.words![wordIndex + 1].time
		: line.time + Math.max(line.duration, 1);
	word.time = clamp(Math.round(timeMs), previousTime, nextTime);
	return recomputeDurations(next, endTimeMs);
}

export function setChordTime(lyric: Lyric, lineIndex: number, chordIndex: number, timeMs: number, endTimeMs?: number): Lyric {
	const next = cloneLyric(lyric);
	const line = next.lines[lineIndex];
	const chord = line?.chords?.[chordIndex];
	if (!line || !chord) return next;

	chord.time = clamp(Math.round(timeMs), line.time, line.time + Math.max(line.duration, 1));
	line.chords!.sort((left, right) => left.time - right.time);
	return recomputeDurations(next, endTimeMs);
}

/** Time for a newly stacked chord: 500 ms after the last word/chord, or the line start. */
export function nextChordTime(line: Line): number {
	const eventTimes = [
		line.time,
		...(line.words ?? []).map((word) => word.time),
		...(line.chords ?? []).map((chord) => chord.time)
	];
	return eventTimes.length === 1 ? line.time : Math.max(...eventTimes) + CHORD_STACK_MS;
}

export function isValidChord(chord: string): boolean {
	return /^[A-Za-z0-9#/+()°\-]+$/.test(chord.trim());
}

export function insertChord(lyric: Lyric, lineIndex: number, timeMs: number, chord: string, endTimeMs?: number): Lyric {
	const next = cloneLyric(lyric);
	const line = next.lines[lineIndex];
	const value = chord.trim();
	if (!line || !isValidChord(value)) return next;

	const time = clamp(Math.round(timeMs), line.time, line.time + Math.max(line.duration, 1));
	const event: ChordEvent = { time, chord: value };
	line.chords = [...(line.chords ?? []), event].sort((left, right) => left.time - right.time);
	return recomputeDurations(next, endTimeMs);
}

/** Replaces any chord at `timeMs` in the line, so a word/chord block owns one chord. */
export function setChordAtTime(lyric: Lyric, lineIndex: number, timeMs: number, chord: string, endTimeMs?: number): Lyric {
	const next = cloneLyric(lyric);
	const line = next.lines[lineIndex];
	const value = chord.trim();
	if (!line || !isValidChord(value)) return next;

	const time = clamp(Math.round(timeMs), line.time, line.time + Math.max(line.duration, 1));
	line.chords = (line.chords ?? []).filter((event) => event.time !== time);
	line.chords.push({ time, chord: value });
	line.chords.sort((left, right) => left.time - right.time);
	return recomputeDurations(next, endTimeMs);
}

export function removeChord(lyric: Lyric, lineIndex: number, chordIndex: number, endTimeMs?: number): Lyric {
	const next = cloneLyric(lyric);
	const line = next.lines[lineIndex];
	if (!line?.chords?.[chordIndex]) return next;

	line.chords.splice(chordIndex, 1);
	return recomputeDurations(next, endTimeMs);
}

/**
 * Reorders a line. The line order changes, but the existing time slots stay in place, so an adjacent
 * move is a time swap. Word and chord times move with their line, clipped to the next line's start.
 */
export function moveLine(lyric: Lyric, from: number, to: number, endTimeMs?: number): Lyric {
	const next = cloneLyric(lyric);
	if (from === to || !next.lines[from] || to < 0 || to >= next.lines.length) return next;

	const slots = next.lines.map((line) => line.time);
	const [moving] = next.lines.splice(from, 1);
	next.lines.splice(to, 0, moving);

	next.lines.forEach((line, index) => {
		const time = slots[index];
		const delta = time - line.time;
		const nextTime = slots[index + 1] ?? (endTimeMs ?? Number.MAX_SAFE_INTEGER);
		line.time = time;
		shiftLineEvents(line, delta, time, nextTime);
	});

	return recomputeDurations(next, endTimeMs);
}

function lineEventTimes(line: Line): number[] {
	const times = [line.time];
	for (const word of line.words ?? []) times.push(word.time);
	for (const chord of line.chords ?? []) times.push(chord.time);
	return times;
}

/**
 * Moves the selected line and every line after it by the same amount. There is no song-end
 * clamp: a lyric can be moved past the audio. Backwards movement stops at 0:00, so the
 * selected block can cross lines above it.
 */
export function shiftTimingsFromLine(
	lyric: Lyric,
	fromLine: number,
	deltaMs: number,
	endTimeMs?: number
): Lyric {
	const next = cloneLyric(lyric);
	if (next.lines.length === 0 || !Number.isFinite(deltaMs)) return next;
	if (fromLine < 0 || fromLine >= next.lines.length) return next;

	const times = next.lines.slice(fromLine).flatMap(lineEventTimes);
	const minTime = Math.min(...times);

	let delta = Math.round(deltaMs);
	delta = Math.max(delta, -minTime);
	if (delta === 0) return next;

	for (let index = fromLine; index < next.lines.length; index += 1) {
		const line = next.lines[index];
		line.time += delta;
		for (const word of line.words ?? []) word.time += delta;
		for (const chord of line.chords ?? []) chord.time += delta;
	}

	return recomputeDurations(next, endTimeMs);
}

/** Moves every line, word and chord; equivalent to shifting from line 0. */
export function shiftAllTimings(lyric: Lyric, deltaMs: number, endTimeMs?: number): Lyric {
	return shiftTimingsFromLine(lyric, 0, deltaMs, endTimeMs);
}

/** Moves the whole lyric so its first line starts at `timeMs`. */
export function setFirstLineStart(lyric: Lyric, timeMs: number, endTimeMs?: number): Lyric {
	const first = lyric.lines[0];
	if (!first) return cloneLyric(lyric);
	return shiftAllTimings(lyric, Math.round(timeMs) - first.time, endTimeMs);
}

export function insertLine(
	lyric: Lyric,
	index: number,
	text = 'line',
	endTimeMs?: number
): Lyric {
	const next = cloneLyric(lyric);
	const target = clamp(index, 0, next.lines.length);
	const previousLine = next.lines[target - 1];
	const followingLine = next.lines[target];

	let time = 0;
	if (previousLine) {
		const lastEvent = Math.max(...lineEventTimes(previousLine));
		time = followingLine
			? Math.round((lastEvent + followingLine.time) / 2)
			: lastEvent + LINE_INSERT_GAP_MS;
	}

	const following = followingLine?.time ?? time + LINE_INSERT_GAP_MS;
	next.lines.splice(target, 0, lineFromText(time, text, following));
	return recomputeDurations(next, endTimeMs);
}

export function deleteLine(lyric: Lyric, index: number, endTimeMs?: number): Lyric {
	const next = cloneLyric(lyric);
	if (!next.lines[index]) return next;

	next.lines.splice(index, 1);
	return recomputeDurations(next, endTimeMs);
}

export function setLineText(lyric: Lyric, index: number, text: string, endTimeMs?: number): Lyric {
	const next = cloneLyric(lyric);
	const line = next.lines[index];
	if (!line) return next;

	const trimmed = singleLineText(text);
	const end = line.time + Math.max(line.duration, DEFAULT_LINE_MS);
	const words = splitWords(trimmed, line.time, end, line.words);

	line.text = trimmed;
	if (words) line.words = words;
	else delete line.words;

	return recomputeDurations(next, endTimeMs);
}
