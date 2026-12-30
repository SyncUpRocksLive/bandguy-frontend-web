import { describe, expect, it } from 'vitest';
import {
	DRUM_PATTERN_MAX_BYTES,
	DRUM_PATTERN_MAX_SECTION_NAME_BYTES,
	DRUM_PATTERN_PPQ,
	DrumEventFlag,
	DrumLane,
	buildDrumBars,
	decodeDrumPattern,
	encodeDrumPattern,
	normaliseDrumPattern,
	millisecondsToTick,
	tickToMilliseconds,
	validateDrumPatternBytes,
	type DrumPattern
} from '@shared/parsers/tracks/DrumTabPattern';
import {
	isDrumTabTrack,
	readDrumTabConfiguration,
	writeDrumTabConfiguration
} from '@shared/parsers/tracks/DrumTabTrack';

function pattern(overrides: Partial<DrumPattern> = {}): DrumPattern {
	return {
		ppq: DRUM_PATTERN_PPQ,
		barCount: 2,
		tempos: [{ tick: 0, bpm: 120 }, { tick: 1920, bpm: 90 }],
		meters: [{ tick: 0, numerator: 4, denominator: 4 }],
		hits: [
			{ tick: 0, lane: DrumLane.BassDrum, velocity: 110, flags: DrumEventFlag.Accent },
			{ tick: 0, lane: DrumLane.HiHat, velocity: 80, flags: 0 },
			{ tick: 480, lane: DrumLane.Snare, velocity: 45, flags: DrumEventFlag.Ghost },
			{ tick: 960, lane: DrumLane.HiHat, velocity: 80, flags: DrumEventFlag.Open }
		],
		sections: [],
		...overrides
	};
}

describe('drum pattern binary', () => {
	it('round-trips a pattern through the binary format', () => {
		const original = pattern();
		const decoded = decodeDrumPattern(encodeDrumPattern(original));

		expect(decoded.ok).toBe(true);
		if (!decoded.ok) return;
		expect(decoded.pattern).toEqual(normaliseDrumPattern(original));
	});

	it('round-trips section markers in tick order', () => {
		const decoded = decodeDrumPattern(encodeDrumPattern(pattern({
			sections: [
				{ tick: 1920, name: 'Verse 3' },
				{ tick: 0, name: 'Intro' },
				{ tick: 960, name: 'Pré-refrain' }
			]
		})));

		expect(decoded.ok).toBe(true);
		if (!decoded.ok) return;
		expect(decoded.pattern.sections).toEqual([
			{ tick: 0, name: 'Intro' },
			{ tick: 960, name: 'Pré-refrain' },
			{ tick: 1920, name: 'Verse 3' }
		]);
	});

	it('reads version 1 patterns as having no sections', () => {
		const bytes = encodeDrumPattern(pattern());
		bytes[4] = 1;
		bytes[9] = 0;
		const decoded = decodeDrumPattern(bytes);

		expect(decoded.ok).toBe(true);
		if (!decoded.ok) return;
		expect(decoded.pattern.sections).toEqual([]);
	});

	it('rejects an overlong section name', () => {
		expect(() => encodeDrumPattern(pattern({
			sections: [{ tick: 0, name: 'x'.repeat(DRUM_PATTERN_MAX_SECTION_NAME_BYTES + 1) }]
		}))).toThrow();
	});

	it('preserves the half-open hi-hat flag', () => {
		const decoded = decodeDrumPattern(encodeDrumPattern(pattern({
			hits: [{ tick: 0, lane: DrumLane.HiHat, velocity: 80, flags: DrumEventFlag.HalfOpen }]
		})));

		expect(decoded.ok).toBe(true);
		if (!decoded.ok) return;
		expect(decoded.pattern.hits[0].flags).toBe(DrumEventFlag.HalfOpen);
	});

	it('sorts tempos, meters and hits', () => {
		const original = pattern({
			tempos: [{ tick: 1920, bpm: 90 }, { tick: 0, bpm: 120 }],
			hits: [
				{ tick: 480, lane: DrumLane.Snare, velocity: 45, flags: DrumEventFlag.Ghost },
				{ tick: 0, lane: DrumLane.HiHat, velocity: 80, flags: 0 }
			]
		});
		const decoded = decodeDrumPattern(encodeDrumPattern(original));

		expect(decoded.ok).toBe(true);
		if (!decoded.ok) return;
		expect(decoded.pattern.tempos.map((tempo) => tempo.tick)).toEqual([0, 1920]);
		expect(decoded.pattern.hits.map((hit) => hit.tick)).toEqual([0, 480]);
	});

	it('rejects a truncated pattern', () => {
		const bytes = encodeDrumPattern(pattern());
		const result = validateDrumPatternBytes(bytes.slice(0, bytes.length - 1));

		expect(result.ok).toBe(false);
	});

	it('rejects trailing bytes', () => {
		const bytes = encodeDrumPattern(pattern());
		const extended = new Uint8Array(bytes.length + 1);
		extended.set(bytes);
		const result = validateDrumPatternBytes(extended);

		expect(result.ok).toBe(false);
	});

	it('rejects a bad magic value', () => {
		const bytes = encodeDrumPattern(pattern());
		bytes[0] = 0;
		const result = validateDrumPatternBytes(bytes);

		expect(result).toEqual({ ok: false, error: 'Not a SyncUpRocks drum pattern.' });
	});

	it('rejects reserved event flags', () => {
		const bytes = encodeDrumPattern(pattern());
		const view = new DataView(bytes.buffer);
		const eventOffset = 20 + 2 * 6 + 1 * 6;
		view.setUint8(eventOffset + 6, 0x80);
		const result = validateDrumPatternBytes(bytes);

		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toContain('reserved');
	});

	it('rejects an out-of-range lane', () => {
		const bytes = encodeDrumPattern(pattern());
		const view = new DataView(bytes.buffer);
		const eventOffset = 20 + 2 * 6 + 1 * 6;
		view.setUint8(eventOffset + 4, 9);
		const result = validateDrumPatternBytes(bytes);

		expect(result.ok).toBe(false);
	});

	it('rejects a pattern larger than the upload cap', () => {
		const hits = Array.from({ length: 160_000 }, (_, index) => ({
			tick: index,
			lane: DrumLane.BassDrum,
			velocity: 100,
			flags: 0
		}));

		expect(() => encodeDrumPattern(pattern({ hits }))).toThrow();
		expect(DRUM_PATTERN_MAX_BYTES).toBe(1024 * 1024);
	});
});

describe('drum pattern timing', () => {
	it('converts ticks to milliseconds across a tempo change', () => {
		const value = pattern();

		expect(tickToMilliseconds(value, 0)).toBe(0);
		expect(Math.round(tickToMilliseconds(value, 1920))).toBe(2000);
		expect(Math.round(tickToMilliseconds(value, 3840))).toBe(4667);
	});

	it('round-trips ticks through milliseconds', () => {
		const value = pattern();

		for (const tick of [0, 120, 960, 1920, 2880]) {
			expect(millisecondsToTick(value, tickToMilliseconds(value, tick))).toBe(tick);
		}
	});

	it('builds bars from the meter map', () => {
		const bars = buildDrumBars(pattern());

		expect(bars).toHaveLength(2);
		expect(bars[0].startTick).toBe(0);
		expect(bars[0].endTick).toBe(1920);
		expect(bars[1].startTick).toBe(1920);
	});

	it('supports mixed meters', () => {
		const bars = buildDrumBars(pattern({
			barCount: 3,
			meters: [
				{ tick: 0, numerator: 4, denominator: 4 },
				{ tick: 1920, numerator: 3, denominator: 4 }
			]
		}));

		expect(bars.map((bar) => bar.endTick - bar.startTick)).toEqual([1920, 1440, 1440]);
	});
});


describe('drum tab track configuration', () => {
	it('identifies the track format case-insensitively', () => {
		expect(isDrumTabTrack({ format: 'DrumTab' })).toBe(true);
		expect(isDrumTabTrack({ format: 'drumtab' })).toBe(true);
		expect(isDrumTabTrack({ format: 'Lyric' })).toBe(false);
	});

	it('keeps unrelated configuration keys', () => {
		const configuration = writeDrumTabConfiguration(
			JSON.stringify({ tags: ['drums', 'practice'] }),
			{
				patternSource: 'gp5',
				patternImporterVersion: 1,
				patternSourceName: 'test.gp5'
			}
		);

		expect(JSON.parse(configuration)).toEqual({
			tags: ['drums', 'practice'],
			patternSource: 'gp5',
			patternImporterVersion: 1,
			patternSourceName: 'test.gp5'
		});
		expect(readDrumTabConfiguration(configuration)).toMatchObject({
			patternSource: 'gp5',
			patternSourceName: 'test.gp5'
		});
	});
});
