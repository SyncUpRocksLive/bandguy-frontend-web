import { describe, expect, it } from 'vitest';
import {
	countInDurationMs,
	startAction,
	describeTransition,
	isDefaultTransition,
	normalizeSetlistConfiguration,
	parseSetlistConfiguration,
	serializeSetlistConfiguration,
	transitionAfter
} from '../../packages/shared/src/setlist/SetlistConfiguration';

describe('parseSetlistConfiguration', () => {
	it('returns an empty configuration for null, empty and broken json', () => {
		expect(parseSetlistConfiguration(null).transitions).toEqual([]);
		expect(parseSetlistConfiguration('').transitions).toEqual([]);
		expect(parseSetlistConfiguration('not json').transitions).toEqual([]);
		expect(parseSetlistConfiguration('{"transitions":"nope"}').transitions).toEqual([]);
	});

	it('reads a count-in, a break and a break with a count-in', () => {
		const config = parseSetlistConfiguration(JSON.stringify({
			transitions: [
				{ afterPosition: 0, start: 'count-in', beats: 8, bpm: 90 },
				{ afterPosition: 2, break: true, start: 'immediate', label: ' Tune down ' },
				{ afterPosition: 3, break: true, start: 'count-in', beats: 4, bpm: 100 }
			]
		}));

		expect(config.transitions).toEqual([
			{ afterPosition: 0, break: false, start: 'count-in', beats: 8, bpm: 90 },
			{ afterPosition: 2, break: true, start: 'immediate', label: 'Tune down' },
			{ afterPosition: 3, break: true, start: 'count-in', beats: 4, bpm: 100 }
		]);
	});

	it('clamps count-in values and ignores a break before the first song', () => {
		const config = parseSetlistConfiguration(JSON.stringify({
			transitions: [
				{ afterPosition: 1, start: 'count-in', beats: 99, bpm: 5 },
				{ afterPosition: 0, break: true, start: 'immediate', label: 'nope' }
			]
		}));

		expect(config.transitions).toEqual([
			{ afterPosition: 1, break: false, start: 'count-in', beats: 16, bpm: 30 },
			{ afterPosition: 0, break: false, start: 'immediate' }
		]);
	});

	it('still reads the earlier kind-based shape', () => {
		const config = parseSetlistConfiguration(JSON.stringify({
			transitions: [
				{ afterPosition: 1, kind: 'count-in', beats: 4, bpm: 120 },
				{ afterPosition: 2, kind: 'break', seconds: 90, label: 'Break' }
			]
		}));

		expect(config.transitions).toEqual([
			{ afterPosition: 1, break: false, start: 'count-in', beats: 4, bpm: 120 },
			{ afterPosition: 2, break: true, start: 'immediate', label: 'Break' }
		]);
	});

	it('drops entries with no position', () => {
		expect(parseSetlistConfiguration(JSON.stringify({ transitions: [{ start: 'count-in' }] })).transitions).toEqual([]);
	});
});

describe('setlist configuration write path', () => {
	it('does not persist default gaps or gaps past the last song', () => {
		const normalized = normalizeSetlistConfiguration(
			{
				transitions: [
					{ afterPosition: 0, break: false, start: 'immediate' },
					{ afterPosition: 2, break: false, start: 'count-in', beats: 4, bpm: 120 },
					{ afterPosition: 4, break: true, start: 'immediate' }
				]
			},
			3
		);

		// Gaps are 0 (before song 1) and 1 (between song 1 and 2); position 4 is past the end.
		expect(normalized.transitions).toEqual([
			{ afterPosition: 2, break: false, start: 'count-in', beats: 4, bpm: 120 }
		]);
	});

	it('keeps the gap before the first song', () => {
		const normalized = normalizeSetlistConfiguration(
			{ transitions: [{ afterPosition: 0, break: false, start: 'count-in', beats: 2, bpm: 60 }] },
			1
		);

		expect(normalized.transitions).toHaveLength(1);
		expect(serializeSetlistConfiguration(normalized)).toContain('"afterPosition":0');
	});

	it('serializes to null when there is nothing but defaults', () => {
		expect(serializeSetlistConfiguration({ transitions: [] })).toBeNull();
		expect(serializeSetlistConfiguration({ transitions: [{ afterPosition: 1, break: false, start: 'immediate' }] })).toBeNull();
	});

	it('round-trips a break with a count-in', () => {
		const raw = serializeSetlistConfiguration({
			transitions: [{ afterPosition: 2, break: true, start: 'count-in', beats: 4, bpm: 96, label: 'Tune down' }]
		});
		expect(parseSetlistConfiguration(raw).transitions).toEqual([
			{ afterPosition: 2, break: true, start: 'count-in', beats: 4, bpm: 96, label: 'Tune down' }
		]);
	});
});

describe('transitionAfter', () => {
	it('defaults to straight in when the gap is not configured', () => {
		const config = parseSetlistConfiguration(null);
		expect(transitionAfter(config, 4)).toEqual({ afterPosition: 4, break: false, start: 'immediate' });
		expect(isDefaultTransition(transitionAfter(config, 4))).toBe(true);
	});

	it('returns the configured transition for that gap', () => {
		const config = parseSetlistConfiguration(JSON.stringify({
			transitions: [{ afterPosition: 0, break: false, start: 'count-in', beats: 4, bpm: 100 }]
		}));
		expect(transitionAfter(config, 0).start).toBe('count-in');
		expect(countInDurationMs(transitionAfter(config, 0))).toBe(2400);
		expect(countInDurationMs(transitionAfter(config, 1))).toBe(0);
	});
});

describe('describeTransition', () => {
	it('describes each combination for the UI', () => {
		expect(describeTransition({ afterPosition: 1, break: false, start: 'immediate' })).toBe('straight in');
		expect(describeTransition({ afterPosition: 1, break: false, start: 'count-in', beats: 4 })).toBe('4 count');
		expect(describeTransition({ afterPosition: 1, break: true, start: 'immediate' })).toBe('break, then straight in');
		expect(describeTransition({ afterPosition: 1, break: true, start: 'count-in', beats: 8 })).toBe('break, then 8 count');
	});
});

describe('startAction', () => {
	it('describes how the song starts, independently of a break', () => {
		expect(startAction({ afterPosition: 1, break: false, start: 'immediate' })).toBe('play');
		expect(startAction({ afterPosition: 1, break: false, start: 'count-in', beats: 4 })).toBe('count-in');
		expect(startAction({ afterPosition: 1, break: true, start: 'immediate' })).toBe('play');
		// A break that is followed by a count-in must still count in when resumed.
		expect(startAction({ afterPosition: 1, break: true, start: 'count-in', beats: 4 })).toBe('count-in');
	});
});

describe('a whole set where every gap breaks and counts in', () => {
	it('maps each song to its own gap, so entering song N uses gap N', () => {
		// What the mixing room writes for four songs, all "pause for a break" plus "count-in".
		const raw = JSON.stringify({
			transitions: [0, 1, 2, 3].map((afterPosition) => ({
				afterPosition,
				break: afterPosition > 0,
				start: 'count-in',
				beats: 4,
				bpm: 120
			}))
		});
		const config = parseSetlistConfiguration(raw);

		expect(normalizeSetlistConfiguration(config, 4).transitions).toHaveLength(4);
		expect(transitionAfter(config, 0)).toMatchObject({ break: false, start: 'count-in' });
		for (const index of [1, 2, 3]) {
			const gap = transitionAfter(config, index);
			expect(gap.break).toBe(true);
			expect(startAction(gap)).toBe('count-in');
			expect(countInDurationMs(gap)).toBe(2000);
		}
	});
});
