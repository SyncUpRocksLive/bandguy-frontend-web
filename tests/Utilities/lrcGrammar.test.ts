import { expect, test } from 'vitest';
import {
	LrcParseError,
	formatLrcTime,
	parseLrcTime,
	scanLrc,
	scanLrcLine
} from '@shared/parsers/lyrics/LrcGrammar';
import { lyricsParser } from '@shared/parsers/lyrics/LyricsFileParser';
import { sanitizeLyrics } from '@shared/parsers/lyrics/LyricSanitizer';
import { LyricFormatVersion } from '@shared/parsers/lyrics/Lyrics';

/**
 * Shaped like the library lines that used to break the sanitizer / parser (angle-bracket chord
 * tokens, brace chord tokens, word times, parentheses). The text is synthetic on purpose: no
 * real song lyrics in tests, ever.
 */
const MIXED_TOKENS =
	"[01:25.66](Nah) I'd be walkin' on <01:28.60,Am>(ho) a {01:29.90,G}test {01:31.30,F7} {01:31.70,C}(line)";

test('parseLrcTime accepts the documented spellings', () => {
	expect(parseLrcTime('00:07.75')).toBe(7750);
	expect(parseLrcTime('00:07:75')).toBe(7750); // tolerated separator variant
	expect(parseLrcTime('00:07.755')).toBe(7755);
	expect(parseLrcTime('00:07')).toBe(7000); // no fraction -> .00
	expect(parseLrcTime('01:25.66')).toBe(85660);
	expect(parseLrcTime('03:12.34')).toBe(192340);
});

test('parseLrcTime rejects nonsense instead of silently returning 0', () => {
	expect(parseLrcTime('00:75.00')).toBeNull(); // seconds > 59
	expect(parseLrcTime('hello')).toBeNull();
	expect(parseLrcTime('')).toBeNull();
});

test('formatLrcTime round-trips with parseLrcTime', () => {
	expect(formatLrcTime(7750)).toBe('00:07.75');
	expect(formatLrcTime(85660)).toBe('01:25.66');
	expect(formatLrcTime(0)).toBe('00:00.00');
	expect(parseLrcTime(formatLrcTime(192340))).toBe(192340);
});

test('formatLrcTime carries hundredths into seconds instead of writing .100', () => {
	expect(formatLrcTime(1999)).toBe('00:02.00');
	expect(formatLrcTime(9999)).toBe('00:10.00');
	expect(formatLrcTime(59999)).toBe('01:00.00');
});

test('fraction-less line times are a real time, not 0', () => {
	const lyric = lyricsParser('[00:07]Hello\n[00:12]World');
	expect(lyric.lines[0].time).toBe(7000);
	expect(lyric.lines[1].time).toBe(12000);
});

test('colon separator in the fraction is normalised', () => {
	const lyric = lyricsParser('[00:07:75]Hello');
	expect(lyric.lines[0].time).toBe(7750);
});

test('angle brackets with a chord are a chord token (used to leak into the text)', () => {
	const sanitized = sanitizeLyrics(MIXED_TOKENS);
	expect(sanitized.strippedCharacters).toBe(0);
	expect(sanitized.text).toBe(MIXED_TOKENS);

	const lyric = lyricsParser(MIXED_TOKENS);
	expect(lyric.type).toBe(LyricFormatVersion.Chords);
	expect(lyric.lines.length).toBe(1);

	const line = lyric.lines[0];
	expect(line.time).toBe(85660);
	expect(line.text).toBe("(Nah) I'd be walkin' on (ho) a test  (line)");
	expect(line.text).not.toContain('01:28.60');
	expect(line.text).not.toContain('<');
	expect(line.text).not.toContain('{');

	expect(line.words?.length).toBe(5);
	expect(line.words!.map((word) => word.time)).toEqual([85660, 88600, 89900, 91300, 91700]);
	// Words carry text only - chords live on their own timeline (see #30)
	expect(line.words!.every((word) => !('chord' in word))).toBe(true);

	// Independent harmony timeline
	expect(line.chords).toEqual([
		{ time: 88600, chord: 'Am' },
		{ time: 89900, chord: 'G' },
		{ time: 91300, chord: 'F7' },
		{ time: 91700, chord: 'C' }
	]);
});

test('brace word times without any chord are Extended, not Basic', () => {
	const lyric = lyricsParser('[00:07.75]{00:09.15}Hello {00:10.00}world');
	expect(lyric.type).toBe(LyricFormatVersion.Extended);
	expect(lyric.lines[0].text).toBe('Hello world');
	expect(lyric.lines[0].chords).toBeUndefined();
	expect(lyric.lines[0].words?.map((word) => word.time)).toEqual([9150, 10000]);
});

test('a chord without a following word is still a chord event', () => {
	const lyric = lyricsParser('[00:07.75]{00:09.15,G}Hello {00:12.00,C}\n[00:20.00]next');
	const line = lyric.lines[0];
	expect(line.chords).toEqual([
		{ time: 9150, chord: 'G' },
		{ time: 12000, chord: 'C' }
	]);
	// No fake word for the trailing chord
	expect(line.words?.length).toBe(1);
	expect(line.words![0].text).toBe('Hello ');
	expect(line.text).toBe('Hello ');
});

test('ID tags are captured as metadata', () => {
	const lyric = lyricsParser(
		['[ar:Some Artist]', '[ti:A Song]', '[al:An Album]', '[re:creator]', '[ve:1.0]', '[au:someone]', '[length:03:12.34]', '[offset:-500]', '[00:12.00]hello'].join('\n')
	);

	expect(lyric.lines.length).toBe(1);
	expect(lyric.meta).toMatchObject({
		ar: 'Some Artist',
		ti: 'A Song',
		al: 'An Album',
		re: 'creator',
		ve: '1.0',
		au: 'someone',
		length: 192340,
		offset: -500
	});
});

test('unknown metadata tags and bad values are warnings, not failures', () => {
	const lyric = lyricsParser('[zz:value]\n[length:nope]\n[00:12.00]hello');
	expect(lyric.lines.length).toBe(1);
	expect(lyric.issues?.map((issue) => issue.code)).toContain('unknown-metadata');
	expect(lyric.issues?.map((issue) => issue.code)).toContain('invalid-metadata');
	expect(lyric.meta?.length).toBeUndefined();
});

test('a joined repeated line timestamp is split into two lines', () => {
	const lyric = lyricsParser('[00:07.75][00:07.75]Hello');

	expect(lyric.lines.map((line) => [line.time, line.text])).toEqual([
		[7750, ''],
		[7750, 'Hello']
	]);
});

test('malformed time tokens are rejected with a position', () => {
	// `<00:09.15}` is stopped earlier, by the sanitizer (the stray `<` is an
	// unsupported character), so it is asserted separately below.
	const cases: Array<[string, string]> = [
		['[00:07.75]{00:09.15,GHello', 'malformed-token'],
		['[00:07.75][00:09.15}Hello', 'malformed-token'],
		['[00:75.00]Hello', 'invalid-time']
	];

	for (const [input, code] of cases) {
		let error: unknown;
		try {
			lyricsParser(input);
		} catch (err) {
			error = err;
		}

		expect(error, input).toBeInstanceOf(LrcParseError);
		const parseError = error as LrcParseError;
		expect(parseError.code, input).toBe(code);
		expect(parseError.message, input).toMatch(/line \d+, column \d+/);
	}
});

test('an unmatched angle bracket is stopped by the sanitizer', () => {
	const sanitized = sanitizeLyrics('[00:07.75]<00:09.15}Hello');
	expect(sanitized.strippedCharacters).toBe(1);
	expect(sanitized.firstInvalid?.char).toBe('<');
	expect(sanitized.firstInvalid?.line).toBe(1);
});

test('lines without a line time are ignored with a warning', () => {
	const lyric = lyricsParser('[Verse 1]\n[00:12.00]hello');
	expect(lyric.lines.length).toBe(1);
	expect(lyric.issues?.map((issue) => issue.code)).toContain('line-without-time');
});

test('word times that go backwards are reported, not silently accepted', () => {
	const lyric = lyricsParser('[00:10.00]{00:11.00,G}one {00:05.00,C}two');
	const issue = lyric.issues?.find((value) => value.code === 'out-of-order-time');
	expect(issue?.severity).toBe('warning');
	expect(issue?.message).toMatch(/goes backwards/);
	expect(issue?.line).toBe(1);
});

test('chord names are not limited to the old narrow character set', () => {
	const lyric = lyricsParser('[00:07.75]{00:09.15,C(add9)}hello {00:10.00,D/F#}there {00:11.00,G7sus4}');
	expect(lyric.type).toBe(LyricFormatVersion.Chords);
	expect(lyric.lines[0].chords?.map((chord) => chord.chord)).toEqual(['C(add9)', 'D/F#', 'G7sus4']);
	expect(lyric.lines[0].text).toBe('hello there ');
});

test('a timestamp-only line is kept as an instrumental line', () => {
	const lyric = lyricsParser('[00:07.75]hello\n[00:12.00]\n[00:20.00]bye');
	expect(lyric.lines.length).toBe(3);
	expect(lyric.lines.map((line) => line.text)).toEqual(['hello', '', 'bye']);
	expect(lyric.lines[1].words).toBeUndefined();
});

test('scanLrcLine classifies tokens and keeps text runs', () => {
	const scan = scanLrcLine(3, MIXED_TOKENS);
	expect(scan.issues).toEqual([]);

	const kinds = scan.items.map((item) => item.kind);
	expect(kinds[0]).toBe('lineTime');
	expect(kinds.filter((kind) => kind === 'chordTime').length).toBe(4);
	expect(kinds.filter((kind) => kind === 'text').length).toBe(5);
});

test('scanLrc does not throw and reports per-line positions', () => {
	const scan = scanLrc('[00:07.75]ok\n[00:09.00]<00:09.15}bad');
	const errors = scan.issues.filter((issue) => issue.severity === 'error');
	expect(errors.length).toBe(1);
	expect(errors[0].line).toBe(2);
	expect(errors[0].column).toBeGreaterThan(1);
});
