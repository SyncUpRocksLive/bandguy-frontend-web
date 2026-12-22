import { expect, test } from 'vitest';
import { buildDisplayLine, buildDisplayLines, buildGroups, groupAlpha, visibleGroupsAt } from '../../apps/jam/src/Components/SongPlayback/lyricDisplay';
import { LyricFormatVersion } from '@shared/parsers/lyrics/Lyrics';
import type { Line, Lyric } from '@shared/parsers/lyrics/Lyrics';

function line(overrides: Partial<Line> = {}): Line {
	return { time: 10000, duration: 4000, text: 'hello world', ...overrides };
}

/** Segment text and the chords placed above it. */
function cellSummary(display: ReturnType<typeof buildDisplayLine>) {
	return display!.cells.map((cell) => [cell.text, cell.chords.map((chord) => chord.chord)]);
}

test('a chord that starts on a segment hangs on that segment', () => {
	const display = buildDisplayLine(
		line({
			words: [
				{ time: 10000, duration: 1000, text: 'hello ' },
				{ time: 11000, duration: 3000, text: 'world' }
			],
			chords: [
				{ time: 10000, chord: 'C' },
				{ time: 11000, chord: 'G' }
			]
		}),
		true
	)!;

	expect(cellSummary(display)).toEqual([
		['hello ', ['C']],
		['world', ['G']]
	]);
});

test('a chord with no word under it goes above the next segment', () => {
	const display = buildDisplayLine(
		line({
			text: 'hello world',
			words: [
				{ time: 10000, duration: 1000, text: 'hello ' },
				{ time: 11000, duration: 3000, text: 'world' }
			],
			chords: [
				{ time: 10000, chord: 'C' },
				{ time: 10500, chord: 'G' },
				{ time: 11000, chord: 'Am' }
			]
		}),
		true
	)!;

	// 10.50 is a chord change over a held note: it is played into "world"
	expect(cellSummary(display)).toEqual([
		['hello ', ['C']],
		['world', ['G', 'Am']]
	]);
	// The display never invents segments: the model still tiles the text exactly.
	expect(display.cells.map((cell) => cell.text).join('')).toBe('hello world');
});

test('a chord after the last segment stays on the last segment', () => {
	const display = buildDisplayLine(
		line({
			text: 'hello',
			words: [{ time: 10000, duration: 2000, text: 'hello' }],
			chords: [
				{ time: 10000, chord: 'C' },
				{ time: 13000, chord: 'Am' }
			]
		}),
		true
	)!;

	expect(cellSummary(display)).toEqual([['hello', ['C', 'Am']]]);
	expect(display.cells[0].chords[1].end).toBe(14000);
});

test('a mid word chord change keeps the segments and adds a cell', () => {
	const display = buildDisplayLine(
		line({
			text: 'Hello',
			words: [
				{ time: 10000, duration: 500, text: 'Hel' },
				{ time: 10500, duration: 3500, text: 'lo' }
			],
			chords: [{ time: 10500, chord: 'D' }]
		}),
		true
	)!;

	expect(cellSummary(display)).toEqual([
		['Hel', []],
		['lo', ['D']]
	]);
});

test('an instrumental line is chords only', () => {
	const display = buildDisplayLine(
		line({
			text: '',
			words: undefined,
			chords: [
				{ time: 10000, chord: 'Dm' },
				{ time: 11500, chord: 'Bb' }
			]
		}),
		true
	)!;

	expect(display.text).toBe('');
	expect(display.hasText).toBe(false);
	expect(display.cells).toEqual([]);
	expect(display.chords.map((mark) => mark.chord)).toEqual(['Dm', 'Bb']);
});

test('lines with nothing to show are dropped, including empty instrumentals', () => {
	const lyrics: Lyric = {
		type: LyricFormatVersion.Chords,
		duration: 30000,
		lines: [
			line({ time: 0, duration: 2000, text: 'sing this' }),
			line({ time: 2000, duration: 2000, text: '' }), // instrumental, no chords
			line({ time: 4000, duration: 2000, text: '', chords: [{ time: 4000, chord: 'C' }] }),
			line({ time: 6000, duration: 2000, text: '' })
		]
	};

	const displayed = buildDisplayLines(lyrics);

	expect(displayed.length).toBe(2);
	expect(displayed[0].text).toBe('sing this');
	expect(displayed[1].chords[0].chord).toBe('C');
});

test('Basic lines keep their text and get no chord row', () => {
	const lyrics: Lyric = {
		type: LyricFormatVersion.Basic,
		duration: 10000,
		lines: [line({ time: 0, duration: 10000, text: 'plain line', words: undefined })]
	};

	const [display] = buildDisplayLines(lyrics);

	expect(display.showChords).toBe(false);
	expect(display.cells).toEqual([]);
	expect(display.hasText).toBe(true);
	expect(display.text).toBe('plain line');
});

test('the chord row is shown for chord files, so rows line up', () => {
	const display = buildDisplayLine(line({ words: [{ time: 10000, duration: 4000, text: 'hello world' }], chords: [] }), true)!;

	expect(display.showChords).toBe(true);
	expect(display.cells[0].chords).toEqual([]);
});

/** Six one-line-per-line fixture: groups of two, two groups visible. */
function sixDisplayLines() {
	const lines: DisplayLine[] = [];
	for (let i = 0; i < 6; i++) {
		lines.push({
			time: (i + 1) * 2000,
			duration: 2000,
			text: `line ${i + 1}`,
			cells: [],
			chords: [],
			hasText: true,
			showChords: false
		});
	}

	return lines;
}

test('groups are pinned to a slot and never swap places', () => {
	const groups = buildGroups(sixDisplayLines(), 12000, 2, 2);

	expect(groups.map((group) => [group.key, group.row])).toEqual([[0, 0], [1, 1], [2, 0]]);

	// while the first two lines play, the next two cue in below them
	expect(visibleGroupsAt(groups, 2000, 2).map((group) => group.key)).toEqual([0, 1]);

	// line 3 starts: group 1 keeps the bottom slot and group 2 takes the free top
	// slot. It must not slide up into slot 0.
	expect(visibleGroupsAt(groups, 6000, 2).map((group) => group.key)).toEqual([2, 1]);
	expect(visibleGroupsAt(groups, 6000, 2).map((group) => group.row)).toEqual([0, 1]);

	// line 5 starts: group 2 is still in slot 0, group 1 is gone
	expect(visibleGroupsAt(groups, 10000, 2).map((group) => group.key)).toEqual([2]);
});

test('a queued group fades in over the time it waits', () => {
	const groups = buildGroups(sixDisplayLines(), 12000, 2, 2);

	// group 1 is cued when group 0 starts (2000) and starts playing at 6000, so it
	// fades in across those four seconds and is only half visible at 4000
	expect(groupAlpha(groups, 1, 2000)).toBe(0.3);
	expect(groupAlpha(groups, 1, 4000)).toBeCloseTo(0.65, 6);
	expect(groupAlpha(groups, 1, 5999)).toBeCloseTo(0.9998, 3);
	expect(groupAlpha(groups, 1, 6000)).toBe(1);

	// the group that is playing is always fully visible
	expect(groupAlpha(groups, 0, 2000)).toBe(1);

	// a group that only waits 800ms is half faded in after 400ms - short wait,
	// fast fade (the same 400ms into a 4000ms wait is only 10%)
	const uneven: DisplayLine[] = [
		{ time: 0, duration: 800, text: 'a', cells: [], chords: [], hasText: true, showChords: false },
		{ time: 800, duration: 800, text: 'b', cells: [], chords: [], hasText: true, showChords: false },
		{ time: 1600, duration: 800, text: 'c', cells: [], chords: [], hasText: true, showChords: false }
	];
	const quick = buildGroups(uneven, 2400, 1, 2);
	expect(groupAlpha(quick, 1, 400)).toBeCloseTo(0.65, 6);
});

test('a queued group is dimmed when it is first cued, never invisible', () => {
	const groups = buildGroups(sixDisplayLines(), 12000, 2, 2);

	// before the group ahead of it starts, it is still dim, so the slot is filled
	expect(groupAlpha(groups, 1, 1000)).toBe(0.3);
	// the first group brightens from the top of the song
	expect(groupAlpha(groups, 0, 0)).toBe(0.3);
	expect(groupAlpha(groups, 0, 1000)).toBeCloseTo(0.65, 6);
});
