import { expect, test } from 'vitest';
import { render } from 'svelte/server';
import Viewer from '../../apps/jam/src/Components/SongPlayback/BasicLyricViewer.svelte';
import { lyricsParser } from '@shared/parsers/lyrics/LyricsFileParser';

/**
 * The playback highlight is binary and must start exactly on the time slot of a
 * word or a chord - no sweep, no extrapolation.
 */
function renderAt(lrc: string, tick: number) {
	const lyrics = lyricsParser(lrc);
	const { body } = render(Viewer, { props: { lyrics, tick } });

	return {
		lyrics,
		/** text of every segment that is currently highlighted */
		activeWords: [...body.matchAll(/<span class="word-text[^"]*active[^"]*"[^>]*>([^<]*)</g)].map((match) => match[1]),
		/** chord labels that are currently highlighted */
		activeChords: [...body.matchAll(/<span class="chord-text[^"]*active[^"]*"[^>]*>([^<]*)</g)].map((match) => match[1]),
		/** every segment in order, highlighted or not */
		allWords: [...body.matchAll(/<span class="word-text[^"]*"[^>]*>([^<]*)</g)].map((match) => match[1]),
		/** every chord label in order, highlighted or not */
		chordLabels: [...body.matchAll(/<span class="chord-text[^"]*"[^>]*>([^<]*)</g)].map((match) => match[1])
	};
}

const LRC = ['[00:10.00]{00:10.00,C}One {00:11.00,G}two {00:12.00,Am}three', '[00:14.00]{00:14.00,F}four {00:15.00,C}five'].join('\n');

test('a word is highlighted only inside its own time slot', () => {
	expect(renderAt(LRC, 9999).activeWords).toEqual([]);
	expect(renderAt(LRC, 10000).activeWords).toEqual(['One ']);
	expect(renderAt(LRC, 10400).activeWords).toEqual(['One ']);
	expect(renderAt(LRC, 10999).activeWords).toEqual(['One ']);
	expect(renderAt(LRC, 11000).activeWords).toEqual(['two ']);
	expect(renderAt(LRC, 12000).activeWords).toEqual(['three']);
});

test('a chord is highlighted only inside its own time slot', () => {
	expect(renderAt(LRC, 9999).activeChords).toEqual([]);
	expect(renderAt(LRC, 10000).activeChords).toEqual(['C']);
	expect(renderAt(LRC, 11000).activeChords).toEqual(['G']);
	expect(renderAt(LRC, 12000).activeChords).toEqual(['Am']);
	// second line starts at 14s, so nothing from line one is lit any more
	expect(renderAt(LRC, 14100).activeChords).toEqual(['F']);
});

test('a chord with no word under it is its own cell and lights up on time', () => {
	// 12.50 is a chord change over a held note: no word starts there
	const lrc = '[00:10.00]{00:10.00,C}One {00:12.00,G}two';
	const { lyrics } = renderAt(lrc, 12000);

	expect(lyrics.lines[0].words?.map((word) => word.text)).toEqual(['One ', 'two']);

	expect(renderAt(lrc, 11999).activeChords).toEqual(['C']);
	expect(renderAt(lrc, 12000).activeChords).toEqual(['G']);
	expect(renderAt(lrc, 12000).activeWords).toEqual(['two']);
});

test('a segment ends at the next chord change, even when no word follows', () => {
	// The word "One" is sung from 10.00 and the chord changes at 10.80 without a
	// new word: the highlight must not be stretched to the next line.
	const lrc = ['[00:10.00]{00:10.00,C}One {00:10.80,G}', '[00:20.00]next line'].join('\n');
	const { lyrics } = renderAt(lrc, 10800);

	const [first] = lyrics.lines;
	expect(first.words).toEqual([{ time: 10000, duration: 800, text: 'One ' }]);
	expect(renderAt(lrc, 10799).activeWords).toEqual(['One ']);
	expect(renderAt(lrc, 10800).activeWords).toEqual([]);
});

test('all segments are rendered in order and tile the line text', () => {
	const { lyrics, allWords } = renderAt(LRC, 10000);

	expect(allWords).toEqual(['One ', 'two ', 'three', 'four ', 'five']);
	expect(allWords.map((text) => text).join('')).toBe(lyrics.lines.map((line) => line.text).join(''));
});

test('repeated chord timestamps render without a key collision', () => {
	// The library really contains two chord changes on the same timestamp. A keyed
	// each on the time threw inside Svelte and left the whole viewer blank.
	const lrc = '[00:10.00]{00:10.00,C}One {00:10.00,G}two';

	expect(() => renderAt(lrc, 10000)).not.toThrow();
	// segments without a chord render an &nbsp; placeholder to keep the row aligned
	expect(renderAt(lrc, 10000).chordLabels.filter((label) => label.trim().length > 0)).toEqual(['C', 'G']);
	expect(renderAt(lrc, 10000).activeChords).toEqual(['G']);
});

test('a group keeps its slot when it starts playing instead of jumping to the top', () => {
	// 2 lines per group, 2 groups visible: lines 1-2 on top, lines 3-4 below.
	const sixLines = [2000, 4000, 6000, 8000, 10000, 12000]
		.map((time, index) => `[00:${String(time / 1000).padStart(2, '0')}.00]line ${index + 1}`)
		.join('\n');

	expect(renderAt(sixLines, 2000).allWords).toEqual(['line 1', 'line 2', 'line 3', 'line 4']);

	// Line 3 starts: it has to stay in the lower half and lines 5-6 must cue into
	// the top half. Scrolling the whole display up is the bug this guards against.
	expect(renderAt(sixLines, 6000).allWords).toEqual(['line 5', 'line 6', 'line 3', 'line 4']);

	// Line 5 starts in the top half.
	expect(renderAt(sixLines, 10000).allWords).toEqual(['line 5', 'line 6']);
});

test('a queued group is rendered semi-transparent while it waits', () => {
	const sixLines = [2000, 4000, 6000, 8000, 10000, 12000]
		.map((time, index) => `[00:${String(time / 1000).padStart(2, '0')}.00]line ${index + 1}`)
		.join('\n');

	// at 4000 the top group is playing (opacity 1) and the bottom group is part
	// way through its fade-in
	const bodyOf = (tick: number) => render(Viewer, { props: { lyrics: lyricsParser(sixLines), tick } }).body;
	const round = (values: number[]) => values.map((value) => Math.round(value * 1000) / 1000);
	const opacities = (body: string) =>
		[...body.matchAll(/style="opacity:\s*([0-9.]+)/g)].map((match) => Number(match[1]));

	expect(round(opacities(bodyOf(2000)))).toEqual([1, 0.3]);
	expect(round(opacities(bodyOf(4000)))).toEqual([1, 0.65]);
	expect(round(opacities(bodyOf(5000)))).toEqual([1, 0.825]);
});

test('a [offset:] tag does not shift the highlight', () => {
	// Cues are built on absolute song time, and so are the lyrics: the tag is recorded in meta
	// and ignored, so highlighting must be identical whether it is present or not.
	const shifted = `[offset:+2000]\n${LRC}`;

	expect(renderAt(shifted, 10400).activeWords).toEqual(renderAt(LRC, 10400).activeWords);
	expect(renderAt(shifted, 10400).activeWords.length).toBeGreaterThan(0);
	expect(renderAt(shifted, 9999).activeWords).toEqual([]);
});
