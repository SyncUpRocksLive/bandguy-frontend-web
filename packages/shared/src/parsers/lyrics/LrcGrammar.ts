/**
 * LRC grammar - the single source of truth for lyric syntax.
 *
 * Every consumer (sanitizer, parser, editor validator) tokenizes through this
 * module, so a token that the sanitizer keeps can never be "unsupported
 * characters" for the parser, and vice versa.
 *
 * Line time (required for a lyric line):
 *   [mm:ss]        fraction-less, accepted (authoring convenience), means .00
 *   [mm:ss.xx]     canonical LRC (hundredths; 1-3 digits accepted)
 *   [mm:ss:xx]     tolerated variant, normalised to `.`
 *
 * Inline (per word) time:
 *   {mm:ss.xx}         word/syllable start, no chord change
 *   {mm:ss.xx,Chord}   word/syllable start AND chord change at that time
 *   <mm:ss.xx>         legacy Enhanced-LRC spelling of `{...}` (import only)
 *   <mm:ss.xx,Chord>   legacy spelling with chord
 *
 * Metadata (one per line, no line time):
 *   [ar:artist] [ti:title] [al:album] [by:...] [re:...] [ve:...] [au:...]
 *   [length:mm:ss.xx] [offset:+-ms]
 *
 * Anything else that looks like a bracketed timestamp (`{00:09.15`,
 * `<00:09.15}`, `[00:09.15}`) is a hard error with line + column instead of
 * being silently treated as lyric text - that silent fallback is what used to
 * leak `00:09.15}` into the song.
 */

import { LyricFormatVersion } from './Lyrics';

/** `mm:ss` with an optional fraction (`mm:ss.xx` / `mm:ss:xx`). */
const TIME_SOURCE = String.raw`\d{1,3}:\d{2}(?:[.:]\d{1,3})?`;

/** Chord names: `C`, `F7`, `A#dim`, `C/E`, `Ebmaj7`, `C(add9)`, `G7sus4`, `D°`. */
const CHORD_SOURCE = String.raw`[A-Za-z0-9#/+()°\-]+`;

/** Any complete lyric token (line time, word time, chord time). */
export const LRC_TOKEN_SOURCE =
	String.raw`\[` + TIME_SOURCE + String.raw`\]` +
	String.raw`|<` + TIME_SOURCE + String.raw`(?:,` + CHORD_SOURCE + String.raw`)?>` +
	String.raw`|\{` + TIME_SOURCE + String.raw`(?:,` + CHORD_SOURCE + String.raw`)?\}`;

/** Fresh instance per call, so callers can use it with `matchAll` or `exec`. */
export function lyricTokenRegex(): RegExp {
	return new RegExp(LRC_TOKEN_SOURCE, 'g');
}

/**
 * Removes LRC time/chord tokens from text. Repeats until stable so fragments left by a
 * malformed token cannot join into a new valid token after the first pass.
 */
export function stripLrcTokens(text: string): string {
	let current = text;
	for (let pass = 0; pass < 8; pass += 1) {
		const next = current.replace(lyricTokenRegex(), '');
		if (next === current) return current;
		current = next;
	}
	return current;
}

const LINE_TIME_TOKEN = new RegExp(String.raw`\[` + TIME_SOURCE + String.raw`\]`, 'g');
const METADATA_LINE_START = /^\[[A-Za-z][A-Za-z0-9 _-]*\s*:/;

/**
 * Splits paste artifacts like `[00:10.00]last line[00:00.00]first line` into separate
 * lines. Multiple line timestamps on one line are otherwise a hard grammar error.
 */
export function splitRepeatedLineTimes(line: string): string[] {
	if (METADATA_LINE_START.test(line)) return [line];

	LINE_TIME_TOKEN.lastIndex = 0;
	const matches = [...line.matchAll(LINE_TIME_TOKEN)];
	if (matches.length < 2) return [line];

	const segments: string[] = [];
	let cursor = 0;
	for (const match of matches) {
		const index = match.index ?? 0;
		const before = line.slice(cursor, index).trim();
		if (before) segments.push(before);
		cursor = index;
	}

	const tail = line.slice(cursor).trim();
	if (tail) segments.push(tail);
	return segments.length > 1 ? segments : [line];
}

/**
 * Tokenizer used for classification. Capture groups:
 * 1 line time, 2 angle time, 3 angle chord, 4 brace time, 5 brace chord.
 */
const SCAN_TOKEN = new RegExp(
	String.raw`\[(` + TIME_SOURCE + String.raw`)\]` +
	String.raw`|<(` + TIME_SOURCE + String.raw`)(?:,(` + CHORD_SOURCE + String.raw`))?>` +
	String.raw`|\{(` + TIME_SOURCE + String.raw`)(?:,(` + CHORD_SOURCE + String.raw`))?\}`,
	'g'
);

const TIME_VALUE = new RegExp(String.raw`^(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?$`);

/** `[ar:Someone]` / `[length:03:12.34]` - tag, then value. */
const METADATA_LINE = /^\[([A-Za-z][A-Za-z0-9 _-]*)\s*:\s*([^\]]*)\]$/;

/**
 * A whole metadata line, for the sanitizer: `[ar:Someone]`, `[re:www.example.com/lrc/maker]`,
 * `[length:04:53.40]`. Metadata values are plain text that is never rendered as markup, so
 * they may carry URLs and other punctuation the lyric body may not - but not `<` or `>`: a
 * value containing those does not match, and is then sanitised like lyric text.
 * Mirrored by <c>LyricSanitizer.LrcMetadataLine</c> in the API.
 */
export const LRC_METADATA_LINE_SOURCE = String.raw`\[[A-Za-z][A-Za-z0-9 _-]*[ \t]*:[ \t]*[^\]\r\n<>]*\]`;

export function lyricMetadataLineRegex(): RegExp {
	return new RegExp(LRC_METADATA_LINE_SOURCE, 'gm');
}

/** Start of something that was meant to be a token but is malformed. */
const BROKEN_TOKEN = /[[{<]\d{1,3}:\d{2}/;

interface LrcTimeItemBase {
	/** Start of the token in the line, 0-based. */
	start: number;
	/** End (exclusive) of the token in the line, 0-based. */
	end: number;
	/** Source text of the token, e.g. `{00:12.44,C}`. */
	raw: string;
	/** Milliseconds from the start of the track. */
	time: number;
}

/** `[mm:ss.xx]` - starts a line. */
export type LrcLineTimeItem = LrcTimeItemBase & { kind: 'lineTime' };

/** `{mm:ss.xx}` / `<mm:ss.xx>` - starts a word/syllable, no chord change. */
export type LrcWordTimeItem = LrcTimeItemBase & { kind: 'wordTime' };

/** `{mm:ss.xx,Chord}` / `<mm:ss.xx,Chord>` - starts a word and changes chord. */
export type LrcChordTimeItem = LrcTimeItemBase & { kind: 'chordTime'; chord: string };

export type LrcTimeItem = LrcLineTimeItem | LrcWordTimeItem | LrcChordTimeItem;

export interface LrcTextItem {
	kind: 'text';
	start: number;
	end: number;
	text: string;
}

export interface LrcMetadataItem {
	kind: 'metadata';
	start: number;
	end: number;
	raw: string;
	tag: string;
	value: string;
}

export type LrcItem = LrcTimeItem | LrcTextItem | LrcMetadataItem;

export type LrcIssueSeverity = 'error' | 'warning';

export type LrcIssueCode =
	| 'malformed-token'
	| 'invalid-time'
	| 'repeated-line-time'
	| 'line-without-time'
	| 'unknown-metadata'
	| 'invalid-metadata'
	| 'out-of-order-time';

export interface LrcIssue {
	severity: LrcIssueSeverity;
	code: LrcIssueCode;
	/** Human readable, shown in the editor toast / console. */
	message: string;
	/** 1-based line number. */
	line: number;
	/** 1-based column number. */
	column: number;
}

export interface LrcLineScan {
	/** 1-based line number. */
	number: number;
	items: LrcItem[];
	issues: LrcIssue[];
}

export interface LrcScanResult {
	lines: LrcLineScan[];
	issues: LrcIssue[];
}

/** Thrown when a file cannot be parsed. Carries the offending position. */
export class LrcParseError extends Error {
	readonly code: LrcIssueCode;
	readonly line: number;
	readonly column: number;

	constructor(issue: LrcIssue) {
		super(`${issue.message} (line ${issue.line}, column ${issue.column})`);
		this.name = 'LrcParseError';
		this.code = issue.code;
		this.line = issue.line;
		this.column = issue.column;
	}
}

/** Parses `mm:ss`, `mm:ss.xx` or `mm:ss:xx` into milliseconds. */
export function parseLrcTime(text: string): number | null {
	const match = TIME_VALUE.exec(text.trim());
	if (!match) {
		return null;
	}

	const minutes = Number(match[1]);
	const seconds = Number(match[2]);
	if (seconds > 59) {
		return null;
	}

	const fraction = match[3] ? Number(match[3]) / 10 ** match[3].length : 0;
	return Math.round((minutes * 60 + seconds + fraction) * 1000);
}

/** Formats milliseconds as `mm:ss.xx` (the canonical LRC form). */
export function formatLrcTime(ms: number): string {
	const totalHundredths = Math.max(0, Math.round(ms / 10));
	const minutes = Math.floor(totalHundredths / 6000);
	const seconds = Math.floor((totalHundredths % 6000) / 100);
	const hundredths = totalHundredths % 100;
	return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

/** Position of a 0-based line offset, as 1-based line/column. */
function position(line: number, index: number): { line: number; column: number } {
	return { line, column: index + 1 };
}

/**
 * Splits a single line into tokens and text runs.
 *
 * `line` must already have its line endings removed; leading/trailing spaces are
 * allowed and are kept inside the surrounding text runs.
 */
export function scanLrcLine(lineNumber: number, line: string): LrcLineScan {
	const items: LrcItem[] = [];
	const issues: LrcIssue[] = [];
	const trimmed = line.trim();

	if (trimmed.length === 0) {
		return { number: lineNumber, items, issues };
	}

	const metadata = METADATA_LINE.exec(trimmed);
	if (metadata && !/^\d/.test(trimmed.slice(1))) {
		items.push({
			kind: 'metadata',
			start: 0,
			end: trimmed.length,
			raw: trimmed,
			tag: metadata[1].trim().toLowerCase(),
			value: metadata[2].trim()
		});
		return { number: lineNumber, items, issues };
	}

	let lastIndex = 0;
	SCAN_TOKEN.lastIndex = 0;
	let match: RegExpExecArray | null;

	while ((match = SCAN_TOKEN.exec(line)) !== null) {
		const start = match.index;
		const end = start + match[0].length;

		if (start > lastIndex) {
			items.push({ kind: 'text', start: lastIndex, end: start, text: line.slice(lastIndex, start) });
		}

		const isLineTime = match[1] !== undefined;
		const angleTime = match[2];
		const braceTime = match[4];
		const timeText = match[1] ?? angleTime ?? braceTime ?? '';
		const chord = match[3] ?? match[5];
		const time = parseLrcTime(timeText);

		if (time === null) {
			const at = position(lineNumber, start);
			issues.push({
				severity: 'error',
				code: 'invalid-time',
				message: `Invalid time '${timeText}' (seconds must be 00-59, e.g. 00:07.75)`,
				...at
			});
		} else if (isLineTime) {
			items.push({ kind: 'lineTime', start, end, raw: match[0], time });
		} else if (chord) {
			items.push({ kind: 'chordTime', start, end, raw: match[0], time, chord });
		} else {
			items.push({ kind: 'wordTime', start, end, raw: match[0], time });
		}

		lastIndex = end;
	}

	if (lastIndex < line.length) {
		items.push({ kind: 'text', start: lastIndex, end: line.length, text: line.slice(lastIndex) });
	}

	// A broken token in a timed line is an error, not lyric text.
	for (const item of items) {
		if (item.kind !== 'text') {
			continue;
		}

		const broken = BROKEN_TOKEN.exec(item.text);
		if (broken) {
			const at = position(lineNumber, item.start + broken.index);
			issues.push({
				severity: 'error',
				code: 'malformed-token',
				message: `Malformed time token '${item.text.slice(broken.index, broken.index + 12).trim()}' (brackets must match and the time must be complete)`,
				...at
			});
		}
	}

	const lineTimes = items.filter(isLineTime);
	if (lineTimes.length === 0) {
		const at = position(lineNumber, 0);
		issues.push({
			severity: 'warning',
			code: 'line-without-time',
			message: `Line ignored: it has no [mm:ss.xx] line time`,
			...at
		});
	} else if (lineTimes.length > 1) {
		const at = position(lineNumber, lineTimes[1].start);
		issues.push({
			severity: 'error',
			code: 'repeated-line-time',
			message: 'Repeated line timestamps are not supported - duplicate the line instead',
			...at
		});
	}

	return { number: lineNumber, items, issues };
}

/** Scans a whole file. Never throws; callers decide what to do with `issues`. */
export function scanLrc(text: string): LrcScanResult {
	const lines = text.split('\n').map((line, index) => scanLrcLine(index + 1, line));
	const issues = lines.flatMap((line) => line.issues);
	return { lines, issues };
}

/** First error in a list of issues, if any. */
export function firstLrcError(issues: LrcIssue[]): LrcIssue | undefined {
	return issues.find((issue) => issue.severity === 'error');
}

/** Throws an {@link LrcParseError} when `issues` contains an error. */
export function throwOnLrcErrors(issues: LrcIssue[]): void {
	const error = firstLrcError(issues);
	if (error) {
		throw new LrcParseError(error);
	}
}

/** True for a `[mm:ss.xx]` line time. */
export function isLineTime(item: LrcItem): item is LrcLineTimeItem {
	return item.kind === 'lineTime';
}

/** True when the item carries a timestamp. */
export function isLrcTimeItem(item: LrcItem): item is LrcTimeItem {
	return item.kind === 'lineTime' || item.kind === 'wordTime' || item.kind === 'chordTime';
}

/** True when the file uses inline (per word / per chord) timings. */
export function detectLyricFormat(scanned: LrcScanResult): LyricFormatVersion {
	let hasWordTime = false;

	for (const line of scanned.lines) {
		for (const item of line.items) {
			if (item.kind === 'chordTime') {
				return LyricFormatVersion.Chords;
			}
			if (item.kind === 'wordTime') {
				hasWordTime = true;
			}
		}
	}

	return hasWordTime ? LyricFormatVersion.Extended : LyricFormatVersion.Basic;
}

/** Metadata tags that carry a number of milliseconds. */
export const LRC_TIME_METADATA = ['length', 'offset'] as const;

/** Metadata tags understood by the parser (any other tag is a warning). */
export const LRC_KNOWN_METADATA = ['ar', 'ti', 'al', 'by', 're', 've', 'au', 'length', 'offset'] as const;
