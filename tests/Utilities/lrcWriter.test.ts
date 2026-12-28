import { expect, test } from 'vitest';
import { lyricsParser } from '../../packages/shared/src/parsers/lyrics/LyricsFileParser';
import { serializeLyrics } from '../../packages/shared/src/parsers/lyrics/LrcWriter';
import { validateLyricEditorText } from '../../packages/shared/src/parsers/lyrics/LyricEditorValidation';
import { LyricFormatVersion } from '../../packages/shared/src/parsers/lyrics/Lyrics';

function roundTrip(source: string) {
	return lyricsParser(serializeLyrics(lyricsParser(source)));
}

test('word and chord timings round-trip through serialize and parse', () => {
	const source = [
		'[ar:Some Artist]',
		'[ti:Song Title]',
		'[00:00.00]{00:00.00,C}Hel{00:00.50,G}lo',
		'[00:02.00]{00:02.00,Am}world'
	].join('\n');

	const first = lyricsParser(source);
	const second = roundTrip(source);

	expect(second.meta?.ar).toBe('Some Artist');
	expect(second.meta?.ti).toBe('Song Title');
	expect(second.lines.map((line) => line.text)).toEqual(['Hello', 'world']);
	expect(second.lines[0].words?.map((word) => [word.text, word.time])).toEqual([
		['Hel', 0],
		['lo', 500]
	]);
	expect(second.lines[0].chords?.map((chord) => [chord.chord, chord.time])).toEqual([
		['C', 0],
		['G', 500]
	]);
	expect(second.lines[1].words?.map((word) => [word.text, word.time])).toEqual([['world', 2000]]);
	expect(second.lines[1].chords).toEqual([{ chord: 'Am', time: 2000 }]);
	expect(second.lines.map((line) => line.time)).toEqual(first.lines.map((line) => line.time));
});

test('a chord after the last word stays a chord event', () => {
	const source = '[00:00.00]{00:00.00,C}Hel{00:01.00,G}lo{00:02.00,Am}';
	const parsed = roundTrip(source);

	expect(parsed.lines[0].text).toBe('Hello');
	expect(parsed.lines[0].words?.map((word) => word.time)).toEqual([0, 1000]);
	expect(parsed.lines[0].chords?.map((chord) => [chord.chord, chord.time])).toEqual([
		['C', 0],
		['G', 1000],
		['Am', 2000]
	]);
});

test('line-only lyrics stay line-only', () => {
	const source = '[00:00.00]alpha\n[00:03.00]beta';
	const parsed = roundTrip(source);

	expect(parsed.lines.map((line) => [line.time, line.text])).toEqual([
		[0, 'alpha'],
		[3000, 'beta']
	]);
	expect(parsed.lines.every((line) => line.words === undefined)).toBe(true);
});

test('unknown metadata tags survive a round-trip', () => {
	const source = '[xx:Value]\n[00:00.00]alpha';
	const parsed = roundTrip(source);

	expect(parsed.meta?.raw?.xx).toBe('Value');
	expect(parsed.lines[0].text).toBe('alpha');
});

test('line text cannot inject another line timestamp', () => {
	const output = serializeLyrics({
		type: LyricFormatVersion.Basic,
		duration: 3000,
		lines: [{ time: 0, duration: 3000, text: 'alpha[00:01.00]beta' }]
	});

	expect(output).toBe('[00:00.00]alphabeta');
	expect(validateLyricEditorText(output).valid).toBe(true);
});
