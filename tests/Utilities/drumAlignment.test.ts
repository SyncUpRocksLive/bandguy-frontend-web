import { describe, expect, it } from 'vitest';
import {
	DRUM_ALIGNMENT_MAX_ANCHORS,
	alignmentCoverage,
	alignmentSegments,
	analyseCues,
	barBeatAtTick,
	barNumberAtTick,
	emptyDrumAlignment,
	nearestBarDownbeatTick,
	nearestBeatTick,
	normaliseAnchors,
	nudgeAnchor,
	readDrumAlignment,
	removeAnchor,
	songMsToTick,
	suggestNextAnchorTick,
	tickToSongMs,
	upsertAnchor,
	writeDrumAlignment,
	type DrumAlignment,
	type DrumAnchor
} from '@shared/parsers/tracks/DrumAlignment';
import {
	DRUM_PATTERN_PPQ,
	millisecondsToTick,
	tickToMilliseconds,
	type DrumPattern
} from '@shared/parsers/tracks/DrumTabPattern';

const BEAT = DRUM_PATTERN_PPQ;
const BAR = BEAT * 4;

/** 16 bars of 4/4 at 60 BPM: one bar is 4 seconds, the pattern is 64 seconds long. */
function pattern(overrides: Partial<DrumPattern> = {}): DrumPattern {
	return {
		ppq: DRUM_PATTERN_PPQ,
		barCount: 16,
		tempos: [{ tick: 0, bpm: 60 }],
		meters: [{ tick: 0, numerator: 4, denominator: 4 }],
		hits: [],
		sections: [],
		...overrides
	};
}

function alignment(...anchors: DrumAnchor[]): DrumAlignment {
	return { version: 1, anchors };
}

function frequency(patternMs: number, tickSpan: number, ppq = DRUM_PATTERN_PPQ): number {
	return (tickSpan * 60_000) / (ppq * patternMs);
}

describe('drum alignment parsing', () => {
	it('treats a missing or corrupt configuration as unwarped', () => {
		for (const configuration of [undefined, '', 'not json', '[]', '{"tags":["x"]}']) {
			const read = readDrumAlignment(configuration);
			expect(read.alignment.anchors).toEqual([]);
			expect(read.issues).toEqual([]);
		}
	});

	it('ignores an unknown version with an issue instead of failing', () => {
		const read = readDrumAlignment(JSON.stringify({ drumAlignment: { version: 2, anchors: [] } }));
		expect(read.alignment).toEqual(emptyDrumAlignment());
		expect(read.issues).toHaveLength(1);
	});

	it('sorts anchors and keeps the first of a duplicated tick', () => {
		const { anchors, issues } = normaliseAnchors([
			{ tick: BAR * 2, ms: 9000 },
			{ tick: 0, ms: 0 },
			{ tick: BAR * 2, ms: 12000 }
		]);

		expect(anchors).toEqual([
			{ tick: 0, ms: 0 },
			{ tick: BAR * 2, ms: 9000 }
		]);
		expect(issues).toHaveLength(1);
	});

	it('drops anchors that would break monotonic song time', () => {
		const { anchors, issues } = normaliseAnchors([
			{ tick: 0, ms: 0 },
			{ tick: BAR, ms: 5000 },
			{ tick: BAR * 2, ms: 4000 }
		]);

		expect(anchors).toEqual([
			{ tick: 0, ms: 0 },
			{ tick: BAR, ms: 5000 }
		]);
		expect(issues).toHaveLength(1);
	});

	it('drops unusable entries and caps the list', () => {
		expect(normaliseAnchors([{ tick: -1, ms: 0 }, { tick: 0, ms: -5 }, { tick: 1.5, ms: 0 }, { tick: 0, ms: 0 }]).anchors)
			.toEqual([{ tick: 0, ms: 0 }]);

		const many = Array.from({ length: DRUM_ALIGNMENT_MAX_ANCHORS + 10 }, (_, index) => ({
			tick: index * BAR,
			ms: index * 4000
		}));
		expect(normaliseAnchors(many).anchors).toHaveLength(DRUM_ALIGNMENT_MAX_ANCHORS);
	});

	it('round-trips through configuration without touching other keys', () => {
		const original = JSON.stringify({ tags: ['drums'], patternSource: 'gp5' });
		const written = writeDrumAlignment(original, alignment({ tick: 0, ms: 750 }));
		const document = JSON.parse(written);

		expect(document.tags).toEqual(['drums']);
		expect(document.patternSource).toBe('gp5');
		expect(readDrumAlignment(written).alignment.anchors).toEqual([{ tick: 0, ms: 750 }]);

		expect(JSON.parse(writeDrumAlignment(written, emptyDrumAlignment()))).toEqual({
			tags: ['drums'],
			patternSource: 'gp5'
		});
	});
});

describe('drum alignment mapping', () => {
	it('is the pattern tempo map when there are no anchors', () => {
		const value = pattern();
		for (const tick of [0, BEAT, BAR, BAR * 7]) {
			expect(tickToSongMs(value, emptyDrumAlignment(), tick)).toBe(tickToMilliseconds(value, tick));
			expect(songMsToTick(value, emptyDrumAlignment(), tickToMilliseconds(value, tick))).toBe(tick);
		}
	});

	it('translates with a single anchor', () => {
		const value = pattern();
		const warped = alignment({ tick: BAR, ms: 10_000 });

		expect(tickToSongMs(value, warped, 0)).toBe(6000);
		expect(tickToSongMs(value, warped, BAR)).toBe(10_000);
		expect(tickToSongMs(value, warped, BAR * 2)).toBe(14_000);
		expect(songMsToTick(value, warped, 10_000)).toBe(BAR);
	});

	it('reads the implied tempo of an anchored span', () => {
		const value = pattern();
		// Beat 1 at 0:00 and beat 60 at 2:00 implies 29.5 BPM against a notated 60 BPM.
		const warped = alignment({ tick: 0, ms: 0 }, { tick: BEAT * 59, ms: 120_000 });

		const [segment] = alignmentSegments(value, warped);
		expect(segment.bpm).toBeCloseTo(29.5, 5);
		expect(segment.notatedBpm).toBeCloseTo(60, 5);
		expect(segment.warning).toBe('half');

		expect(tickToSongMs(value, warped, BEAT * 59)).toBe(120_000);
		// 30 beats of pattern time (30 s) inside a 59 s span that is stretched to 120 s.
		expect(tickToSongMs(value, warped, BEAT * 30)).toBeCloseTo((120_000 * 30) / 59, 3);
	});

	it('keeps the notated tempo change inside a gap', () => {
		const value = pattern({
			tempos: [
				{ tick: 0, bpm: 60 },
				{ tick: BAR * 8, bpm: 120 }
			]
		});
		const warped = alignment({ tick: 0, ms: 0 }, { tick: BAR * 16, ms: 48_000 });

		// First half is 8 bars at 60 BPM (32 s), second half 8 bars at 120 BPM (16 s).
		const firstHalfNotated = tickToMilliseconds(value, BAR * 8);
		const scale = 48_000 / tickToMilliseconds(value, BAR * 16);
		expect(firstHalfNotated).toBe(32_000);
		expect(tickToSongMs(value, warped, BAR * 8)).toBeCloseTo(firstHalfNotated * scale, 6);
		expect(scale).toBeCloseTo(1, 6);
	});

	it('warps piecewise and inverts exactly', () => {
		const value = pattern();
		const warped = alignment(
			{ tick: 0, ms: 0 },
			{ tick: BAR, ms: 5000 },
			{ tick: BAR * 2, ms: 7000 }
		);

		expect(tickToSongMs(value, warped, 0)).toBe(0);
		expect(tickToSongMs(value, warped, BAR)).toBe(5000);
		expect(tickToSongMs(value, warped, BAR * 2)).toBe(7000);

		for (const tick of [0, 120, BEAT, BAR, BAR * 1.5, BAR * 2, BAR * 3]) {
			expect(songMsToTick(value, warped, tickToSongMs(value, warped, tick))).toBe(Math.round(tick));
		}
	});

	it('extrapolates outside the outermost anchors', () => {
		const value = pattern();
		const warped = alignment({ tick: 0, ms: 1000 }, { tick: BAR, ms: 5000 });

		expect(tickToSongMs(value, warped, BAR * 2)).toBe(9000);
		expect(songMsToTick(value, warped, 9000)).toBe(BAR * 2);
	});

	it('keeps the inverse consistent when the pattern starts before the audio', () => {
		const value = pattern();
		const warped = alignment({ tick: BAR * 4, ms: 0 });

		expect(tickToSongMs(value, warped, 0)).toBe(-16_000);
		expect(songMsToTick(value, warped, 0)).toBe(BAR * 4);
		expect(songMsToTick(value, warped, tickToSongMs(value, warped, BAR * 6))).toBe(BAR * 6);
		expect(songMsToTick(value, warped, -5000)).toBe(BAR * 4);
	});

	it('reports a segment whose implied tempo drifted from its neighbours', () => {
		const value = pattern();
		const warped = alignment(
			{ tick: 0, ms: 0 },
			{ tick: BAR * 4, ms: 16_000 },
			{ tick: BAR * 8, ms: 40_000 }
		);

		const [steady, slow] = alignmentSegments(value, warped);
		expect(steady.bpm).toBeCloseTo(60, 5);
		expect(steady.warning).toBeNull();
		expect(slow.bpm).toBeCloseTo(40, 5);
		expect(slow.warning).toBe('mismatch');
	});

	it('names a counted-twice span', () => {
		const value = pattern();
		const warped = alignment({ tick: 0, ms: 0 }, { tick: BAR * 4, ms: 8000 });
		const [segment] = alignmentSegments(value, warped);

		expect(segment.bpm).toBeCloseTo(120, 5);
		expect(segment.warning).toBe('double');
	});
});

describe('drum alignment authoring helpers', () => {
	it('replaces an anchor on the same tick and removes by tick', () => {
		const warped = alignment({ tick: 0, ms: 0 }, { tick: BAR, ms: 4000 });

		expect(upsertAnchor(warped, 0, 500).anchors).toEqual([
			{ tick: 0, ms: 500 },
			{ tick: BAR, ms: 4000 }
		]);
		expect(removeAnchor(warped, 0).anchors).toEqual([{ tick: BAR, ms: 4000 }]);
		expect(nudgeAnchor(warped, BAR, -100).anchors).toEqual([
			{ tick: 0, ms: 0 },
			{ tick: BAR, ms: 3900 }
		]);
		expect(nudgeAnchor(warped, BAR * 9, -100)).toBe(warped);
	});

	it('clamps a nudge instead of pushing an anchor out of order', () => {
		const warped = alignment({ tick: 0, ms: 50 }, { tick: BAR, ms: 4000 });

		expect(nudgeAnchor(warped, 0, -100).anchors[0].ms).toBe(0);
		expect(nudgeAnchor(warped, 0, -1000).anchors[0].ms).toBe(0);
		expect(nudgeAnchor(warped, 0, 5000).anchors[0].ms).toBe(3999);
		expect(nudgeAnchor(warped, BAR, -5000).anchors[1].ms).toBe(51);
	});

	it('snaps to bar downbeats and beats', () => {
		const value = pattern();
		expect(nearestBarDownbeatTick(value, BAR * 2 + 400)).toBe(BAR * 2);
		expect(nearestBarDownbeatTick(value, BAR * 2 + 1500)).toBe(BAR * 3);
		expect(nearestBeatTick(value, BAR + 100)).toBe(BAR);
		expect(nearestBeatTick(value, BAR + 300)).toBe(BAR + BEAT);
		expect(barNumberAtTick(value, BAR * 4)).toBe(5);
	});

	it('reports coverage gaps and suggests the middle of the widest one', () => {
		const value = pattern();
		const unwarped = alignmentCoverage(value, emptyDrumAlignment());

		expect(unwarped.maxGapBars).toBe(15);
		expect(unwarped.gaps[0]).toEqual({ fromBar: 1, toBar: 16, bars: 15, fromTick: 0, toTick: BAR * 16 });
		expect(suggestNextAnchorTick(value, emptyDrumAlignment())).toBe(BAR * 8);

		const bracketed = alignment({ tick: 0, ms: 0 }, { tick: BAR * 16, ms: 64_000 });
		expect(alignmentCoverage(value, bracketed).maxGapBars).toBe(15);
		expect(suggestNextAnchorTick(value, bracketed)).toBe(BAR * 8);

		const checked = alignment(
			{ tick: 0, ms: 0 },
			{ tick: BAR * 8, ms: 32_000 },
			{ tick: BAR * 16, ms: 64_000 }
		);
		expect(alignmentCoverage(value, checked).maxGapBars).toBe(8);
		expect(suggestNextAnchorTick(value, checked)).toBe(BAR * 4);
	});

	it('names the bar and beat of a tick', () => {
		const value = pattern();
		expect(barBeatAtTick(value, 0)).toEqual({ bar: 1, beat: 1 });
		expect(barBeatAtTick(value, BAR * 4 + BEAT * 2)).toEqual({ bar: 5, beat: 3 });
		expect(barBeatAtTick(value, BAR * 4 + BEAT * 2 + 100)).toEqual({ bar: 5, beat: 3 });
	});

	it('measures how far each cue sits from its bar line', () => {
		const value = pattern();
		const warped = alignment({ tick: 0, ms: 1000 }, { tick: BAR * 16, ms: 65_000 });
		const cues = [
			{ id: 'a', name: 'Cue A', timeMs: 1000 },
			{ id: 'b', name: 'Cue B', timeMs: 5000 },
			{ id: 'c', name: 'Cue C', timeMs: 9000 }
		];

		const rows = analyseCues(value, warped, cues);
		expect(rows.map((row) => row.bar)).toEqual([1, 2, 3]);
		expect(rows[0].offsetMs).toBe(0);
		expect(rows[0].offGrid).toBe(false);
		expect(rows[1].offsetMs).toBeCloseTo(0, 6);
		expect(rows[2].offsetMs).toBeCloseTo(0, 6);

		const late = analyseCues(value, warped, [{ id: 'd', name: 'Cue D', timeMs: 5040 }]);
		expect(late[0].offsetMs).toBeCloseTo(40, 6);
		expect(late[0].offGrid).toBe(true);
		expect(late[0].bar).toBe(2);
	});

	it('has nothing to suggest when the pattern is too short', () => {
		const value = pattern({ barCount: 1 });
		expect(suggestNextAnchorTick(value, emptyDrumAlignment())).toBeNull();
	});
});
