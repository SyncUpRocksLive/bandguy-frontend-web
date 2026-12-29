import { expect, test } from 'vitest';
import { cueLineIndexAt, cueLineStateAt } from '@shared/display/staticTextDisplay';
import {
	DEFAULT_DISPLAY_ROWS,
	readCueLines,
	readCuePrerollMs,
	readDisplayRows,
	readTextTrackConfiguration
} from '@shared/parsers/tracks/TextTrack';

const cues = [
	{ id: 'intro', timeMs: 0 },
	{ id: 'verse', timeMs: 3_000 },
	{ id: 'chorus', timeMs: 9_000 }
];

test('uses the mapped line from the latest cue at or before the playhead', () => {
	const cueLines = { intro: 1, verse: 4, chorus: 8 };

	expect(cueLineIndexAt(cues, cueLines, 10, 0)).toBe(0);
	expect(cueLineIndexAt(cues, cueLines, 10, 5_000)).toBe(3);
	expect(cueLineIndexAt(cues, cueLines, 10, 9_000)).toBe(7);
});

test('preroll starts a line before the cue time', () => {
	const cueLines = { intro: 1, verse: 4, chorus: 8 };
	const preroll = { verse: 500, chorus: 1_100 };

	expect(cueLineIndexAt(cues, cueLines, 10, 2_400, preroll)).toBe(0);
	expect(cueLineIndexAt(cues, cueLines, 10, 2_500, preroll)).toBe(3);
	expect(cueLineIndexAt(cues, cueLines, 10, 7_899, preroll)).toBe(3);
	expect(cueLineIndexAt(cues, cueLines, 10, 7_900, preroll)).toBe(7);
});

test('reports preroll progress from full width down to the cue', () => {
	const cueLines = { intro: 1, verse: 4 };
	const preroll = { verse: 500 };

	expect(cueLineStateAt(cues, cueLines, 10, 2_500, preroll)).toEqual({
		lineIndex: 3,
		prerollFraction: 1
	});
	expect(cueLineStateAt(cues, cueLines, 10, 2_750, preroll).prerollFraction).toBe(0.5);
	expect(cueLineStateAt(cues, cueLines, 10, 3_000, preroll).prerollFraction).toBeNull();
});

test('no preroll indicator without a preroll or a mapped line', () => {
	const cueLines = { intro: 1, verse: 4 };

	expect(cueLineStateAt(cues, cueLines, 10, 2_750, {}).prerollFraction).toBeNull();
	expect(cueLineStateAt(cues, { intro: 1 }, 10, 2_750, { verse: 500 }).prerollFraction).toBeNull();
});

test('preroll cannot move a line before the start of the song', () => {
	expect(cueLineIndexAt([{ id: 'start', timeMs: 500 }], { start: 3 }, 10, 0, { start: 1_100 })).toBe(2);
});

test('unmapped cues keep the previous mapped line', () => {
	const unmapped = [...cues, { id: 'bridge', timeMs: 6_000 }];

	expect(cueLineIndexAt(unmapped, { intro: 1, verse: 4, chorus: 8 }, 10, 7_000)).toBe(3);
});

test('before the first mapped cue, the first line is shown', () => {
	expect(cueLineIndexAt([{ id: 'late', timeMs: 5_000 }], { late: 6 }, 10, 1_000)).toBe(0);
});

test('clamps mappings beyond the line count and ignores invalid mappings', () => {
	expect(cueLineIndexAt(cues, { intro: 1, verse: 99 }, 10, 4_000)).toBe(9);
	expect(cueLineIndexAt(cues, { intro: 1, verse: 0 }, 10, 4_000)).toBe(0);
});

test('sorts cues before choosing the current line', () => {
	const reversed = [...cues].reverse();
	expect(cueLineIndexAt(reversed, { intro: 1, verse: 4, chorus: 8 }, 10, 9_000)).toBe(7);
});

test('reads valid cue lines and preserves other configuration fields', () => {
	const config = readTextTrackConfiguration(
		JSON.stringify({
			cueLines: { intro: 1, verse: 4, bad: 0, wrong: '3' },
			cuePrerollMs: { intro: 500, verse: 0, bad: -100, huge: 20_000 },
			displayRows: 8,
			tempo: 120
		})
	);

	expect(config.tempo).toBe(120);
	expect(readCueLines(config)).toEqual({ intro: 1, verse: 4 });
	expect(readCuePrerollMs(config)).toEqual({ intro: 500 });
	expect(readDisplayRows(config)).toBe(8);
});

test('display rows default to six and ignore invalid values', () => {
	expect(readDisplayRows(readTextTrackConfiguration('{}'))).toBe(DEFAULT_DISPLAY_ROWS);
	expect(readDisplayRows(readTextTrackConfiguration(JSON.stringify({ displayRows: 0 })))).toBe(6);
	expect(readDisplayRows(readTextTrackConfiguration(JSON.stringify({ displayRows: 21 })))).toBe(6);
});
