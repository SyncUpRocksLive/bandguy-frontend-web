import type { ChordEvent, Line, Lyric, LyricMetadata, Word } from './Lyrics';
import { LyricFormatVersion } from './Lyrics';
import { sanitizeLyrics } from './LyricSanitizer';
import {
	LRC_KNOWN_METADATA,
	LRC_TIME_METADATA,
	detectLyricFormat,
	isLineTime,
	formatLrcTime,
	parseLrcTime,
	scanLrc,
	throwOnLrcErrors,
	type LrcIssue,
	type LrcItem,
	type LrcMetadataItem
} from './LrcGrammar';
import { LogError, LogObject } from '@shared/services/Logger';

/** Text of the text runs in `items`, in order. */
function itemsText(items: LrcItem[]): string {
	return items.map((item) => (item.kind === 'text' ? item.text : '')).join('');
}

/** True when `items` contain at least one inline (`<>` / `{}`) time token. */
function hasInlineTime(items: LrcItem[]): boolean {
	return items.some((item) => item.kind === 'wordTime' || item.kind === 'chordTime');
}

function parseBasicLine(lyric: Lyric, items: LrcItem[], time: number): void {
	// Timestamp-only (instrumental) lines are kept: they carry the pacing of the
	// song, even when there is nothing to sing.
	lyric.lines.push({ time, text: itemsText(items).trim(), duration: 0 });
}

/**
 * Builds a line from a `[line time]` plus inline word/chord times.
 *
 * The parser used to trim the whole line before looking at the inline tokens, so
 * the first/last text run is trimmed here as well - line text must stay identical.
 */
function parseInlineLine(lyric: Lyric, items: LrcItem[], lineTime: number, lineNumber: number, issues: LrcIssue[]): Line {
	const content = items.filter((item) => item.kind !== 'metadata' && item.kind !== 'lineTime');

	// The parser used to trim the whole line before looking at the inline tokens, so
	// the first/last text run is trimmed here as well - line text must stay identical.
	const first = content[0];
	if (first?.kind === 'text') {
		first.text = first.text.trimStart();
	}
	const last = content[content.length - 1];
	if (last?.kind === 'text') {
		last.text = last.text.trimEnd();
	}

	const chords: ChordEvent[] = [];
	for (const item of content) {
		if (item.kind === 'chordTime') {
			chords.push({ time: item.time, chord: item.chord });
		}
	}

	// Words are the text runs; each one starts when the token before it starts.
	// Text before the first token belongs to the line start. Empty runs are skipped,
	// so words tile the text exactly and a chord on its own never creates a word.
	const words: Word[] = [];
	let wordTime = lineTime;

	for (const item of content) {
		if (item.kind === 'text') {
			if (item.text.length > 0) {
				words.push({ time: wordTime, duration: 0, text: item.text });
			}
		} else {
			wordTime = item.time;
		}
	}

	// A word that starts after the line's own end, or before it, is a typo in the
	// file (a real one exists in the library: 01:01.11 between 01:58 and 02:02).
	for (let i = 1; i < words.length; i++) {
		if (words[i].time < words[i - 1].time) {
			issues.push({
				severity: 'warning',
				code: 'out-of-order-time',
				message: `Word time goes backwards (${formatLrcTime(words[i - 1].time)} then ${formatLrcTime(words[i].time)}) - that word can never be shown`,
				line: lineNumber,
				column: 1
			});
			break;
		}
	}

	return {
		time: lineTime,
		duration: 0,
		text: words.map((word) => word.text).join(''),
		...(words.length > 0 ? { words } : {}),
		...(chords.length > 0 ? { chords } : {})
	};
}

function applyMetadata(meta: LyricMetadata, item: LrcMetadataItem, line: number, issues: LrcIssue[]): void {
	meta.raw ??= {};
	meta.raw[item.tag] = item.value;

	if (!(LRC_KNOWN_METADATA as readonly string[]).includes(item.tag)) {
		issues.push({
			severity: 'warning',
			code: 'unknown-metadata',
			message: `Unknown tag '${item.tag}' ignored`,
			line,
			column: 1
		});
		return;
	}

	if (!(LRC_TIME_METADATA as readonly string[]).includes(item.tag)) {
		(meta as Record<string, unknown>)[item.tag] = item.value;
		return;
	}

	if (item.tag === 'offset') {
		const offset = /^[+-]?\d+$/.test(item.value) ? Number(item.value) : null;
		if (offset === null) {
			issues.push({
				severity: 'warning',
				code: 'invalid-metadata',
				message: `[offset:${item.value}] is not a number of milliseconds - ignored`,
				line,
				column: 1
			});
			return;
		}

		meta.offset = offset;
		return;
	}

	const length = parseLrcTime(item.value);
	if (length === null) {
		issues.push({
			severity: 'warning',
			code: 'invalid-metadata',
			message: `[length:${item.value}] is not a mm:ss.xx time - ignored`,
			line,
			column: 1
		});
		return;
	}

	meta.length = length;
}

function sortLines(lines: Line[]) {
	return lines.sort((a, b) => a.time - b.time);
}

/** Drops exact duplicates (same start and text), which are usually a double paste. */
function dedupeLines(lines: Line[]): Line[] {
	const seen = new Set<string>();
	return lines.filter((line) => {
		const key = `${line.time}\u0000${line.text}`;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

/**
 * Parses a timestamp into milliseconds. Kept for callers that only need the
 * value; returns 0 for anything that is not a valid time (the parser itself
 * reports those as errors instead).
 */
export function parseTime(time: string): number {
	return parseLrcTime(time) ?? 0;
}

export function lyricsParser(lrc: string): Lyric {
	// Strip anything that cannot be part of a song before parsing (LRC timestamps/chords are kept).
	const sanitized = sanitizeLyrics(lrc);
	if (sanitized.strippedCharacters > 0) {
		LogError(`Lyric Data contained ${sanitized.strippedCharacters} unsupported character(s) - they were stripped`);
	}

	const lyricData = sanitized.text;
	if (lyricData === '' || lyricData.trim().length === 0) {
		throw Error('Empty LRC Data');
	}

	const scanned = scanLrc(lyricData);
	throwOnLrcErrors(scanned.issues);

	const issues: LrcIssue[] = [...scanned.issues];
	const result: Lyric = {
		lines: [],
		type: detectLyricFormat(scanned),
		duration: 0
	};

	for (const scannedLine of scanned.lines) {
		const lineTimes = scannedLine.items.filter(isLineTime);

		if (lineTimes.length === 0) {
			const metadata = scannedLine.items.find((item): item is LrcMetadataItem => item.kind === 'metadata');
			if (metadata) {
				result.meta ??= {};
				applyMetadata(result.meta, metadata, scannedLine.number, issues);
			}
			continue;
		}

		const time = lineTimes[0];

		if (result.type === LyricFormatVersion.Basic) {
			parseBasicLine(result, scannedLine.items, time.time);
			continue;
		}

		result.lines.push(parseInlineLine(result, scannedLine.items, time.time, scannedLine.number, issues));
	}

	// Ensure all lines are in order, then drop accidental duplicate lines from a double paste.
	result.lines = dedupeLines(sortLines(result.lines));

	if (result.type === LyricFormatVersion.Basic) {
		// Go through and adjust line durations. duration for legacy format is 95% of start
		// of our line, and start of next lines lyric
		for (let i = 0; i < result.lines.length; ++i) {
			const l = result.lines[i];
			if (i + 1 < result.lines.length) {
				l.duration = (result.lines[i + 1].time - l.time) * .95;
			} else {
				l.duration = 10000;
			}
		}
	} else {
		// Extended+ follows this:
		for (let i = 0; i < result.lines.length; ++i) {
			const line = result.lines[i];
			const words = line.words ?? [];

			let lineEndTime: number;
			if (i + 1 < result.lines.length) {
				lineEndTime = result.lines[i + 1].time;
			} else {
				// There are no more next lines - take the last word or chord event plus a short
				// tail. `[length:]` is recorded in meta but not applied: everything is absolute
				// song time, so a tag must never stretch a line behind the viewer's back.
				const lastWord = words.length > 0 ? words[words.length - 1].time : line.time;
				const lastChord = line.chords?.length ? line.chords[line.chords.length - 1].time : line.time;
				lineEndTime = Math.max(lastWord, lastChord) + 3000;
			}

			line.duration = (lineEndTime - line.time);

			// A segment is sung until the next thing that happens: the next word, a
			// chord change that has no word under it, or the end of the line. Chord
			// changes without words must still end the highlight, otherwise the last
			// segment is stretched over the whole gap (that is what made the sweep
			// timing look wrong).
			const chordTimes = (line.chords ?? []).map((chord) => chord.time);

			words.forEach((word, wIndex) => {
				let end = wIndex + 1 < words.length ? words[wIndex + 1].time : lineEndTime;

				for (const chordTime of chordTimes) {
					if (chordTime > word.time && chordTime < end) {
						end = chordTime;
					}
				}

				word.duration = end - word.time;
			});
		}
	}

	// Determine total duration.
	// `[length:]` and `[offset:]` are parsed into meta and otherwise ignored - if they are ever
	// supported, they are applied once, to every value, and the LRC file is rebuilt (rather
	// than each consumer adjusting times differently).
	if (issues.length > 0) {
		result.issues = issues;
	}

	LogObject('verbose', 'Parsed Lyrics Result', result);
	if (result.lines.length === 0) {
		LogError(`Lyric File has no valid lines: ${lyricData}`);
		return result;
	}
	const lastLine = result.lines[result.lines.length - 1];
	result.duration = lastLine.time + lastLine.duration;

	return result;
}
