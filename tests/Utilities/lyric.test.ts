import { expect, test } from 'vitest';
import { lyricsParser, parseTime } from '@shared/parsers/lyrics/LyricsFileParser';
import { LyricFormatVersion } from '@shared/parsers/lyrics/Lyrics';
import type { Line } from '@shared/parsers/lyrics/Lyrics';

/** Words must tile the line text: no empty words, no missing characters. */
function expectTiled(line: Line) {
	const words = line.words ?? [];
	expect(words.map((word) => word.text).join('')).toBe(line.text);
	for (const word of words) {
		expect(word.text.length).toBeGreaterThan(0);
	}
}

test('Basic Error Handling', () => {
	expect(() => lyricsParser('')).toThrowError('Empty LRC Data');
	expect(() => lyricsParser('  \t\n\r\n')).toThrowError('Empty LRC Data');
});

test('Joined line timestamps are split before parsing', () => {
	const lyric = lyricsParser('[00:07.75][00:08.75]Hello');

	expect(lyric.lines.map((line) => [line.time, line.text])).toEqual([
		[7750, ''],
		[8750, 'Hello']
	]);
});

test('Exact duplicate lines from a double paste are collapsed', () => {
	const lyric = lyricsParser('[00:00.00]alpha\n[00:04.00]beta\n[00:00.00]alpha');

	expect(lyric.lines.map((line) => [line.time, line.text])).toEqual([
		[0, 'alpha'],
		[4000, 'beta']
	]);
});

test('Correct Type Detection', () => {
	// basic variants
	expect(lyricsParser('[00:07.75]Hello').type).toBe(LyricFormatVersion.Basic);
	expect(lyricsParser('[00:07.75]{ } Hello').type).toBe(LyricFormatVersion.Basic);
	expect(lyricsParser('[00:07.75] < > { }Hello').type).toBe(LyricFormatVersion.Basic);

	// Extended - and `{}` word times without chords are Extended too, not Basic
	expect(lyricsParser('[00:07.75]<00:00.00> { }Hello').type).toBe(LyricFormatVersion.Extended);
	expect(lyricsParser('[00:07.75]{00:00.00} { }Hello').type).toBe(LyricFormatVersion.Extended);

	// Chords - either bracket style, chords win over plain word times
	expect(lyricsParser('[00:07.75]{00:00.00,C} { }Hello').type).toBe(LyricFormatVersion.Chords);
	expect(lyricsParser('[00:07.75]{00:00.00,C} <00:00.00> { }Hello').type).toBe(LyricFormatVersion.Chords);
	expect(lyricsParser('[00:07.75]<00:00.00,C>Hello').type).toBe(LyricFormatVersion.Chords);
});

test('Basic parse: text, times and durations', () => {
	const lyric = lyricsParser(`
	[00:07.75] ( I n t r o )
	[00:28.25] ( I n t r o ) Hi `);

	expect(lyric.type).toBe(LyricFormatVersion.Basic);
	expect(lyric.lines.length).toBe(2);
	expect(lyric.lines[0].text).toBe('( I n t r o )');
	expect(lyric.lines[0].time).toBe(parseTime('00:07.75'));
	expect(lyric.lines[0].duration).toBe((parseTime('00:28.25') - parseTime('00:07.75')) * 0.95);
	expect(lyric.lines[0].words).toBeUndefined();
	expect(lyric.lines[1].text).toBe('( I n t r o ) Hi');
	expect(lyric.lines[1].time).toBe(parseTime('00:28.25'));
	expect(lyric.lines[1].duration).toBe(10000);
	expect(lyric.duration).toBe(parseTime('00:28.25') + 10000);
});

test('Instrumental (timestamp only) lines are kept', () => {
	const lyric = lyricsParser('[00:07.75]hello\n[00:12.00]\n[00:20.00]bye');

	expect(lyric.lines.length).toBe(3);
	expect(lyric.lines.map((line) => line.text)).toEqual(['hello', '', 'bye']);
	expect(lyric.lines[1].time).toBe(12000);
	expect(lyric.lines[1].words).toBeUndefined();
});

test('Chords: harmony timeline is separate from the words', () => {
	const lyric = lyricsParser(`
	[00:07.75]{00:09.15,G}( I n t {00:10.51,A#dim}r o ){00:12.44,C}{00:13.63,G}
	[00:28.25]{00:28.80,G}( I n t {00:30.03,A#dim}r o ){00:32.12,C}{00:33.36,G} Hi `);

	expect(lyric.type).toBe(LyricFormatVersion.Chords);
	expect(lyric.lines.length).toBe(2);

	const first = lyric.lines[0];
	expect(first.time).toBe(parseTime('00:07.75'));
	expect(first.duration).toBe(parseTime('00:28.25') - parseTime('00:07.75'));
	expect(first.text).toBe('( I n t r o )');
	expectTiled(first);

	// Chords are events on their own timeline - including the ones without a word
	expect(first.chords).toEqual([
		{ time: parseTime('00:09.15'), chord: 'G' },
		{ time: parseTime('00:10.51'), chord: 'A#dim' },
		{ time: parseTime('00:12.44'), chord: 'C' },
		{ time: parseTime('00:13.63'), chord: 'G' }
	]);

	// Words only carry text + timing now; a chord on its own adds no word
	expect(first.words?.length).toBe(2);
	expect(first.words![0]).toEqual({ time: parseTime('00:09.15'), duration: parseTime('00:10.51') - parseTime('00:09.15'), text: '( I n t ' });
	expect(first.words![1].text).toBe('r o )');

	const second = lyric.lines[1];
	expect(second.text).toBe('( I n t r o ) Hi');
	expectTiled(second);
	expect(second.words?.length).toBe(3);

	// Last line ends 3s after its last event (the final chord at 00:33.36)
	expect(second.duration).toBe(parseTime('00:33.36') - parseTime('00:28.25') + 3000);
	expect(lyric.duration).toBe(parseTime('00:33.36') + 3000);
});

test('Chords: an instrumental line keeps its chord timeline and no words', () => {
	const lyric = lyricsParser('[00:07.75]hello\n[00:12.00]{00:12.00,C}{00:14.00,G}\n[00:20.00]bye');

	const instrumental = lyric.lines[1];
	expect(instrumental.text).toBe('');
	expect(instrumental.words).toBeUndefined();
	expect(instrumental.chords).toEqual([
		{ time: 12000, chord: 'C' },
		{ time: 14000, chord: 'G' }
	]);
	expect(instrumental.duration).toBe(20000 - 12000);
});

test('Chords: a chord in the middle of a word splits the highlight, not the text', () => {
	const lyric = lyricsParser('[00:07.75]Hel{00:08.00,G}lo there');

	const line = lyric.lines[0];
	expect(line.text).toBe('Hello there');
	expectTiled(line);
	expect(line.words?.map((word) => [word.text, word.time])).toEqual([
		['Hel', 7750],
		['lo there', 8000]
	]);
	expect(line.chords).toEqual([{ time: 8000, chord: 'G' }]);
});

test('Extended: legacy angle bracket word times', () => {
	const lyric = lyricsParser(`
	[00:07.75]<00:09.15>( I n t <00:10.51>r o )<00:12.44><00:13.63>
	[00:28.25]<00:28.80>( I n t <00:30.03>r o )<00:32.12><00:33.36> Hi`);

	expect(lyric.type).toBe(LyricFormatVersion.Extended);
	expect(lyric.lines.length).toBe(2);

	const first = lyric.lines[0];
	expect(first.text).toBe('( I n t r o )');
	expectTiled(first);
	expect(first.words?.map((word) => word.time)).toEqual([parseTime('00:09.15'), parseTime('00:10.51')]);
	expect(first.chords).toBeUndefined();

	const second = lyric.lines[1];
	expect(second.text).toBe('( I n t r o ) Hi');
	expectTiled(second);
	expect(second.words?.map((word) => word.text)).toEqual(['( I n t ', 'r o )', ' Hi']);
	expect(second.duration).toBe(parseTime('00:33.36') - parseTime('00:28.25') + 3000);
	expect(lyric.duration).toBe(parseTime('00:33.36') + 3000);
});

test('Extended: text before the first inline token starts with the line', () => {
	const lyric = lyricsParser(`
	[00:07.75]Hello <00:09.15>( I n t <00:10.51>r o )<00:12.44><00:13.63>
	[00:28.25]<00:28.80>( I n t <00:30.03>r o )<00:32.12><00:33.36> Hi
	[00:40.00]Goodbye`);

	expect(lyric.type).toBe(LyricFormatVersion.Extended);
	expect(lyric.lines.length).toBe(3);
	expect(lyric.lines[0].text).toBe('Hello ( I n t r o )');
	expect(lyric.lines[0].words?.length).toBe(3);
	expect(lyric.lines[0].words![0].time).toBe(parseTime('00:07.75'));
	expectTiled(lyric.lines[0]);
	expect(lyric.lines[1].text).toBe('( I n t r o ) Hi');
	expect(lyric.lines[2].text).toBe('Goodbye');
	expect(lyric.lines[2].words?.length).toBe(1);
});

test('Line durations follow the next line for every format', () => {
	const lyric = lyricsParser(`
	[00:00.00]{00:01.00,G}one
	[00:05.00]{00:06.00,G}two`);

	expect(lyric.lines[0].time).toBe(0);
	expect(lyric.lines[0].duration).toBe(5000);
	expect(lyric.lines[0].words![0].time).toBe(1000);
	expect(lyric.lines[0].words![0].duration).toBe(4000);
	expect(lyric.lines[1].time).toBe(5000);
	expect(lyric.lines[1].duration).toBe(6000 - 5000 + 3000);
	expect(lyric.lines[1].words![0].duration).toBe(3000);
	expect(lyric.duration).toBe(9000);
});

test('[length:] is recorded but does not stretch the last line', () => {
	// Everything is absolute song time (cues share the same clock), so a tag never changes a
	// duration behind the viewer's back.
	const lyric = lyricsParser('[length:00:20.00]\n[00:00.00]one\n[00:05.00]{00:06.00,G}two');

	expect(lyric.meta?.length).toBe(20000);
	expect(lyric.lines[1].duration).toBe(6000 - 5000 + 3000);
	expect(lyric.duration).toBe(6000 + 3000);
});

test('[offset:] is recorded but never shifts a time', () => {
	const lyric = lyricsParser('[offset:+500]\n[00:10.00]{00:11.00,G}one {00:12.00,C}two');

	expect(lyric.meta?.offset).toBe(500);
	expect(lyric.lines[0].time).toBe(10000);
	expect(lyric.lines[0].words?.map((word) => word.time)).toEqual([11000, 12000]);
	expect(lyric.lines[0].chords?.map((chord) => chord.time)).toEqual([11000, 12000]);
	expect(lyric.duration).toBe(15000);
});
