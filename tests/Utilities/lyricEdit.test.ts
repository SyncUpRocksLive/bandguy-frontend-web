import { expect, test } from 'vitest';
import {
	deleteLine,
	ensureWords,
	fromPlainText,
	insertChord,
	insertLine,
	moveLine,
	nextChordTime,
	removeChord,
	setChordAtTime,
	setFirstLineStart,
	setLineText,
	setLineTime,
	setWordTime,
	shiftAllTimings,
	shiftTimingsFromLine
} from '../../packages/shared/src/parsers/lyrics/LyricEdit';
import { serializeLyrics } from '../../packages/shared/src/parsers/lyrics/LrcWriter';
import { validateLyricEditorText } from '../../packages/shared/src/parsers/lyrics/LyricEditorValidation';
import { lyricsParser } from '../../packages/shared/src/parsers/lyrics/LyricsFileParser';

test('plain text is spread across the song duration', () => {
	const lyric = fromPlainText('alpha\nbeta\ngamma', 12000);

	expect(lyric.lines.map((line) => [line.time, line.duration, line.text])).toEqual([
		[0, 4000, 'alpha'],
		[4000, 4000, 'beta'],
		[8000, 4000, 'gamma']
	]);
	expect(lyric.duration).toBe(12000);
});

test('converted plain text serializes to parseable line-timed LRC', () => {
	const lyric = fromPlainText('alpha\nbeta\ngamma', 12000);
	const parsed = lyricsParser(serializeLyrics(lyric));

	expect(parsed.lines.map((line) => [line.time, line.text])).toEqual([
		[0, 'alpha'],
		[4000, 'beta'],
		[8000, 'gamma']
	]);
});

test('twenty plain lines convert to exactly twenty timed lines', () => {
	const text = Array.from({ length: 20 }, (_, index) => `Test line ${index + 1}`).join('\n');
	const lyric = fromPlainText(text, 60000);
	const raw = serializeLyrics(lyric);

	expect(lyric.lines).toHaveLength(20);
	expect(raw.split('\n')).toHaveLength(20);
	expect(lyricsParser(raw).lines).toHaveLength(20);
});

test('plain text strips any LRC tokens before creating lines', () => {
	const lyric = fromPlainText('alpha[00:12.00]beta\n{00:13.00,C}gamma', 12000);

	expect(lyric.lines.map((line) => line.text)).toEqual(['alphabeta', 'gamma']);
	expect(validateLyricEditorText(serializeLyrics(lyric)).valid).toBe(true);
});

test('plain text strips tokens even when fragments would join into a new token', () => {
	const lyric = fromPlainText('a[00:12[00:13.00].00]b', 4000);

	expect(lyric.lines[0].text).toBe('ab');
});

test('editing line text strips a pasted raw line timestamp', () => {
	const lyric = setLineText(fromPlainText('alpha\nbeta', 8000), 0, '[00:12.00]rewritten [00:13.00]', 8000);

	expect(lyric.lines[0].text).toBe('rewritten');
	expect(validateLyricEditorText(serializeLyrics(lyric)).valid).toBe(true);
});

test('editing line text keeps a pasted multi-line value on one line', () => {
	const lyric = setLineText(fromPlainText('alpha\nbeta', 8000), 0, 'one\ntwo', 8000);

	expect(lyric.lines[0].text).toBe('one two');
});

test('ensureWords splits a line-timed lyric into editable words', () => {
	const lyric = ensureWords(fromPlainText('alpha beta', 4000), 4000);

	expect(lyric.lines[0].words?.map((word) => [word.text, word.time])).toEqual([
		['alpha ', 0],
		['beta', 2000]
	]);
});

test('moving a line swaps its time and shifts its words', () => {
	const lyric = ensureWords(fromPlainText('alpha\nbeta\ngamma', 12000), 12000);
	const moved = moveLine(lyric, 0, 1, 12000);

	expect(moved.lines.map((line) => line.text)).toEqual(['beta', 'alpha', 'gamma']);
	expect(moved.lines.map((line) => line.time)).toEqual([0, 4000, 8000]);
	expect(moved.lines[1].words?.[0].time).toBe(4000);
	expect(moved.lines[0].words?.[0].time).toBe(0);
});

test('setting a line time moves and clips its words to the next line', () => {
	const lyric = ensureWords(fromPlainText('alpha\nbeta', 8000), 8000);
	const moved = setLineTime(lyric, 0, 2000, 8000);

	expect(moved.lines[0].time).toBe(2000);
	expect(moved.lines[0].words?.[0].time).toBe(2000);
	expect(moved.lines[0].words?.[0].time).toBeLessThanOrEqual(moved.lines[1].time);
});

test('word timing stays monotonic', () => {
	const lyric = ensureWords(fromPlainText('alpha beta gamma', 9000), 9000);
	const moved = setWordTime(lyric, 0, 1, 0, 9000);

	expect(moved.lines[0].words?.map((word) => word.time)).toEqual([0, 0, 6000]);
});

test('editing text keeps word times when the word count is unchanged', () => {
	const lyric = ensureWords(fromPlainText('alpha beta', 4000), 4000);
	const edited = setLineText(lyric, 0, 'gamma delta', 4000);

	expect(edited.lines[0].text).toBe('gamma delta');
	expect(edited.lines[0].words?.map((word) => [word.text, word.time])).toEqual([
		['gamma ', 0],
		['delta', 2000]
	]);
});

test('insert, delete, and chord edits keep the model consistent', () => {
	const lyric = ensureWords(fromPlainText('alpha\nbeta', 8000), 8000);
	const inserted = insertLine(lyric, 1, 'new line', 8000);
	const chorded = insertChord(inserted, 1, 4000, 'Am', 8000);
	const cleaned = removeChord(chorded, 1, 0, 8000);
	const deleted = deleteLine(cleaned, 1, 8000);

	expect(inserted.lines.map((line) => line.text)).toEqual(['alpha', 'new line', 'beta']);
	expect(chorded.lines[1].chords).toEqual([{ chord: 'Am', time: 4000 }]);
	expect(cleaned.lines[1].chords).toEqual([]);
	expect(deleted.lines.map((line) => line.text)).toEqual(['alpha', 'beta']);
});

test('an inserted line defaults to the placeholder text "line"', () => {
	const base = ensureWords(fromPlainText('alpha\nbeta', 8000), 8000);
	const inserted = insertLine(base, 1, undefined, 8000);

	expect(inserted.lines[1].text).toBe('line');
});

test('inserting between lines uses the midpoint from the previous last event to the next start', () => {
	const base = ensureWords(fromPlainText('alpha beta\ngamma', 8000), 8000);
	const inserted = insertLine(base, 1, 'new line', 8000);

	expect(inserted.lines.map((line) => line.time)).toEqual([0, 3000, 4000]);
});

test('inserting after the last line adds five seconds to its last event', () => {
	const base = ensureWords(fromPlainText('alpha\nbeta', 8000), 8000);
	const inserted = insertLine(base, 2, 'new line', 8000);

	expect(inserted.lines.map((line) => line.time)).toEqual([0, 4000, 9000]);
});

test('inserting the first line starts at zero', () => {
	const inserted = insertLine(fromPlainText('', 0), 0, 'first line', 8000);

	expect(inserted.lines[0].time).toBe(0);
});

test('a new chord stacks 500 ms after the last word or chord', () => {
	const base = ensureWords(fromPlainText('alpha beta', 4000), 4000);
	const withChord = setChordAtTime(base, 0, 3000, 'G', 4000);

	expect(nextChordTime(base.lines[0])).toBe(2500);
	expect(nextChordTime(withChord.lines[0])).toBe(3500);
});

test('a new chord uses the line start when the line has no words or chords', () => {
	expect(nextChordTime({ time: 1200, duration: 2000, text: '' })).toBe(1200);
});

test('setting a chord at a block time replaces the chord for that block', () => {
	const base = ensureWords(fromPlainText('alpha beta', 4000), 4000);
	const withChord = insertChord(base, 0, 0, 'C', 4000);
	const duplicated = insertChord(withChord, 0, 0, 'G', 4000);
	const replaced = setChordAtTime(duplicated, 0, 0, 'Am', 4000);

	expect(replaced.lines[0].chords).toEqual([{ chord: 'Am', time: 0 }]);
});

test('a chord after the last word remains a chord-only event', () => {
	const base = ensureWords(fromPlainText('alpha', 4000), 4000);
	const withChord = setChordAtTime(base, 0, 3000, 'G', 4000);
	const parsed = lyricsParser(serializeLyrics(withChord));

	expect(withChord.lines[0].words?.map((word) => word.text)).toEqual(['alpha']);
	expect(withChord.lines[0].chords).toEqual([{ chord: 'G', time: 3000 }]);
	expect(parsed.lines[0].text).toBe('alpha');
	expect(parsed.lines[0].chords).toEqual([{ chord: 'G', time: 3000 }]);
});

test('shifting all timings moves lines, words and chords together', () => {
	const lyric = insertChord(ensureWords(fromPlainText('alpha\nbeta', 8000), 8000), 0, 1000, 'C', 20000);
	const shifted = shiftAllTimings(lyric, 5000, 20000);

	expect(shifted.lines.map((line) => line.time)).toEqual([5000, 9000]);
	expect(shifted.lines[0].words?.map((word) => word.time)).toEqual([5000]);
	expect(shifted.lines[0].chords).toEqual([{ chord: 'C', time: 6000 }]);
});

test('shifting all timings backwards clamps at zero and keeps spacing', () => {
	const base = shiftAllTimings(ensureWords(fromPlainText('alpha\nbeta', 8000), 8000), 2000, 20000);
	const shifted = shiftAllTimings(base, -5000, 20000);

	expect(shifted.lines.map((line) => line.time)).toEqual([0, 4000]);
});

test('shifting all timings forwards can move past the song end', () => {
	const base = ensureWords(fromPlainText('alpha\nbeta', 8000), 8000);
	const shifted = shiftAllTimings(base, 10000, 8000);

	expect(shifted.lines.map((line) => line.time)).toEqual([10000, 14000]);
});

test('shifting from a selected line leaves earlier lines alone', () => {
	const base = ensureWords(fromPlainText('alpha\nbeta\ngamma', 12000), 12000);
	const shifted = shiftTimingsFromLine(base, 1, 2000, 12000);

	expect(shifted.lines.map((line) => line.time)).toEqual([0, 6000, 10000]);
});

test('shifting from a selected line backwards can cross earlier lines', () => {
	const base = ensureWords(fromPlainText('alpha\nbeta\ngamma', 12000), 12000);
	const shifted = shiftTimingsFromLine(base, 1, -10000, 12000);

	expect(shifted.lines.map((line) => line.time)).toEqual([0, 0, 4000]);
});

test('setting the first line start moves the whole lyric', () => {
	const base = ensureWords(fromPlainText('alpha\nbeta', 8000), 8000);
	const shifted = setFirstLineStart(base, 3000, 20000);

	expect(shifted.lines.map((line) => line.time)).toEqual([3000, 7000]);
});

test('ensureWords does not invent word times for a zero-length line slot', () => {
	const lyric = lyricsParser('[00:00.00]alpha\n[00:00.00]beta');
	const withWords = ensureWords(lyric, 1000);

	expect(withWords.lines[0].words).toBeUndefined();
	expect(withWords.lines[1].words?.length).toBeGreaterThan(0);
});

test('opening rich mode does not change a one-copy line count', () => {
	const raw = serializeLyrics(fromPlainText('alpha\nbeta\ngamma', 12000));
	const rich = ensureWords(lyricsParser(raw), 12000);
	const back = serializeLyrics(rich);

	expect(lyricsParser(back).lines.map((line) => line.text)).toEqual(['alpha', 'beta', 'gamma']);
});
