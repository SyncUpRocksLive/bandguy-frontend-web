/**
 * Lyric (LRC) sanitizer.
 *
 * Goal: a lyric file can only ever contain characters that make up a song, so
 * script injection (or any other stray byte) is impossible by construction.
 *
 * Allowed outside of LRC syntax tokens:
 *  - letters (any language) and numbers
 *  - spaces (tabs / non-breaking spaces are normalised to a single space)
 *  - LRC characters: [ ] { } , : .
 *  - basic punctuation: ! ? @ # ( ) - + & ' ~ " *
 * Everything else is stripped (< > / \ | = " ; % ` ...).
 *
 * LRC syntax tokens are preserved verbatim, because the parser needs them and
 * they cannot carry script content:
 *  - line times:      [00:07.75]  [00:07]
 *  - word times:      <00:09.15>  {00:09.15}
 *  - chord / word:    {00:12.44,C}  <01:28.60,Am>  {00:00.00}
 * Anything that merely looks like an angle bracket (e.g. `<script>`) is *not* a
 * timestamp, so it is treated as plain text and stripped.
 *
 * The token pattern lives in `LrcGrammar` and is shared with the parser, so a
 * token the parser understands can never be reported as unsupported content.
 * That mismatch used to make a valid `<01:28.60,Am>` token look like two stray
 * characters.
 *
 * Carriage returns are stripped as well: `\n` is the only line break, so CRLF
 * (Windows) and lone CR endings both end up without a `\r`. Line-ending
 * normalisation is never reported as dropped content.
 */

import { firstLrcError, scanLrc, type LrcIssue } from './LrcGrammar';
import { lyricTokenRegex } from './LrcGrammar';

/** Allowed LRC syntax characters. */
const ALLOWED_LRC_CHARS = '[]{},:.';

/** Allowed everyday punctuation. */
const ALLOWED_PUNCTUATION = `!.?@#()-+&'~"*`;

const LETTER_OR_NUMBER = /^[\p{L}\p{N}]$/u;

/** Timestamps + chord tokens; the pattern is owned by `LrcGrammar`. */
const LRC_TOKEN = lyricTokenRegex();

/** First character that the sanitizer refused to keep. */
export interface InvalidLyricCharacter {
	/** The offending character (as a printable string). */
	char: string;
	/** Its Unicode code point, handy for logs (e.g. `0x3C` for `<`). */
	codePoint: number;
	/** 1-based line number in the supplied text. */
	line: number;
	/** 1-based column number in the supplied text. */
	column: number;
}

export interface LyricSanitizeResult {
	/** Clean lyric text. May be empty when the input was empty or all garbage. */
	text: string;
	/**
	 * Number of unsupported characters that were stripped, plus tabs /
	 * non-breaking spaces normalised to a space. This is what a validator should
	 * report on: whitespace tidy-up (blank lines, trailing spaces) is not
	 * counted here, only genuinely invalid content.
	 */
	strippedCharacters: number;
	/**
	 * Where the first unsupported character was found, or `null` when nothing but
	 * whitespace was normalised. Used for the "why did it fail" message.
	 */
	firstInvalid: InvalidLyricCharacter | null;
	/** True when the clean text differs from the input (line endings excluded). */
	changed: boolean;
}

/**
 * Structural limits for stored lyric text.
 *
 * Mirrored exactly by backend/SyncUpRocks.Types/LyricSanitizer.cs (same numbers, same
 * messages, same order of checks). If you change a value here, change it there and
 * update both test suites - the server is the second opinion, not a different rulebook.
 */
export const LYRIC_LIMITS = {
	/** Maximum characters in the stored lyric text. */
	maxCharacters: 10_000,
	/** Maximum UTF-8 size of the stored lyric text. Also the upload transport cap. */
	maxBytes: 15_000,
	/** Maximum number of lines. */
	maxLines: 200,
	/** Maximum length of a single line. */
	maxLineLength: 500
} as const;

const NUMBER_FORMAT = new Intl.NumberFormat('en-US');

/** UTF-8 size in bytes, matching what the API measures on the wire. */
export function utf8ByteLength(text: string): number {
	return new TextEncoder().encode(text).length;
}

/**
 * Structural checks on text that is about to be stored. Mirrors
 * `LyricSanitizer.TryValidate` on the server, message for message, so the same input
 * is accepted or rejected on both sides.
 *
 * Call it with the *sanitized* text: the sanitizer trims lines and drops blank ones,
 * so measuring the raw input would count lines that are never stored.
 */
export function validateLyricLimits(text: string): string | null {
	if (text.trim().length === 0) {
		return 'Lyric content cannot be empty.';
	}

	if (text.length > LYRIC_LIMITS.maxCharacters) {
		return `Lyric content is too long (max ${NUMBER_FORMAT.format(LYRIC_LIMITS.maxCharacters)} characters).`;
	}

	if (utf8ByteLength(text) > LYRIC_LIMITS.maxBytes) {
		return `Lyric content is too large (max ${NUMBER_FORMAT.format(LYRIC_LIMITS.maxBytes)} bytes).`;
	}

	const lines = text.split('\n');
	if (lines.length > LYRIC_LIMITS.maxLines) {
		return `Lyric content has too many lines (max ${LYRIC_LIMITS.maxLines}).`;
	}

	if (lines.some((line) => line.length > LYRIC_LIMITS.maxLineLength)) {
		return `A lyric line is too long (max ${LYRIC_LIMITS.maxLineLength} characters).`;
	}

	return null;
}

export function isAllowedLyricCharacter(char: string): boolean {
	return (
		char === ' ' ||
		LETTER_OR_NUMBER.test(char) ||
		ALLOWED_LRC_CHARS.includes(char) ||
		ALLOWED_PUNCTUATION.includes(char)
	);
}

/**
 * Carriage returns are removed, so `\n` is the only line break (CRLF and lone CR
 * both lose their `\r`). This is line-ending normalisation, not dropped content:
 * it is never counted in `strippedCharacters`.
 */
function normalizeLineEndings(input: string): string {
	return input.replace(/\r/g, '');
}

export function sanitizeLyrics(input: string | null | undefined): LyricSanitizeResult {
	const normalized = normalizeLineEndings(input ?? '');

	if (normalized.length === 0) {
		return { text: '', strippedCharacters: 0, firstInvalid: null, changed: false };
	}

	// Ranges covered by recognised LRC syntax tokens are kept verbatim.
	const protectedRanges: Array<[number, number]> = [];
	for (const match of normalized.matchAll(LRC_TOKEN)) {
		protectedRanges.push([match.index, match.index + match[0].length]);
	}

	let sanitized = '';
	let strippedCharacters = 0;
	let firstInvalid: InvalidLyricCharacter | null = null;
	let line = 1;
	let column = 1;
	let rangeIndex = 0;

	for (let index = 0; index < normalized.length; ) {
		while (rangeIndex < protectedRanges.length && index >= protectedRanges[rangeIndex][1]) {
			rangeIndex++;
		}

		const range = protectedRanges[rangeIndex];
		const isProtected = range !== undefined && index >= range[0] && index < range[1];

		// Iterating by code point keeps multi-byte letters intact.
		const codePoint = normalized.codePointAt(index)!;
		const char = String.fromCodePoint(codePoint);
		index += char.length;

		if (isProtected) {
			sanitized += char;
			column++;
			continue;
		}

		if (char === '\n') {
			sanitized += char;
			line++;
			column = 1;
			continue;
		}

		if (char === '\t' || char === '\u00a0') {
			sanitized += ' ';
			strippedCharacters++;
			column++;
			continue;
		}

		if (isAllowedLyricCharacter(char)) {
			sanitized += char;
			column++;
			continue;
		}

		strippedCharacters++;
		firstInvalid ??= { char, codePoint, line, column };
		column++;
	}

	// Trim each line and drop empty ones.
	const text = sanitized
		.split('\n')
		.map((value) => value.trim())
		.filter((value) => value.length > 0)
		.join('\n');

	return { text, strippedCharacters, firstInvalid, changed: text !== normalized };
}

export interface LyricValidationResult {
	/** True when the text can be saved and played as-is. */
	valid: boolean;
	/** Result of {@link sanitizeLyrics}. */
	sanitized: LyricSanitizeResult;
	/** Structural problems found by the grammar (errors and warnings). */
	issues: LrcIssue[];
	/** First structural error, the one to show the user. */
	error: LrcIssue | null;
	/** Size / line-count problem, checked on the sanitized text. */
	limitError: string | null;
}

/**
 * Validates lyric text the way the parser will read it: sanitize, then tokenize
 * with the shared grammar. This is what the editor uses, so "it saved" implies
 * "it parses".
 */
export function validateLyrics(input: string | null | undefined): LyricValidationResult {
	const sanitized = sanitizeLyrics(input);
	// Limits run on the sanitized text, because that is what gets stored: blank lines
	// are dropped and trailing spaces are trimmed before the line count matters.
	const limitError = validateLyricLimits(sanitized.text);
	const scan = scanLrc(sanitized.text);
	const error = firstLrcError(scan.issues) ?? null;
	return {
		valid: error === null && limitError === null && sanitized.strippedCharacters === 0,
		sanitized,
		issues: scan.issues,
		error,
		limitError
	};
}

/** Formats a code point as `U+003C` for logs and user messages. */
export function formatCodePoint(codePoint: number): string {
	return `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
}

/**
 * Renders a character for display, escaping anything the user could not see in the
 * message: control characters and zero-width / format characters. There is no byte order
 * mark handling, so a BOM is reported as `\uFEFF` like any other invalid character -
 * printing it raw would produce an empty-looking quote.
 */
export function formatLyricCharacter(char: string): string {
	const codePoint = char.codePointAt(0) ?? 0;
	const invisible =
		codePoint < 0x20 ||
		codePoint === 0x7f ||
		codePoint === 0xfeff ||
		(codePoint >= 0x200b && codePoint <= 0x200f) ||
		codePoint === 0x2060 ||
		codePoint === 0x2028 ||
		codePoint === 0x2029;

	if (invisible) {
		return `\\u${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
	}

	return char;
}
