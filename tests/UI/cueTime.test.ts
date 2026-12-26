import { describe, expect, it } from 'vitest';
import {
	clampTimeMs,
	formatPosition,
	joinTimeParts,
	splitTimeMs,
	stepTimeField,
	withFieldValue
} from '@shared/display/CueTime';

describe('splitTimeMs', () => {
	it('splits whole milliseconds into mm/ss/ms', () => {
		expect(splitTimeMs(0)).toEqual({ minutes: 0, seconds: 0, milliseconds: 0 });
		expect(splitTimeMs(123456)).toEqual({ minutes: 2, seconds: 3, milliseconds: 456 });
		expect(splitTimeMs(3599999)).toEqual({ minutes: 59, seconds: 59, milliseconds: 999 });
	});

	it('round-trips through joinTimeParts', () => {
		for (const value of [0, 1, 999, 1000, 61001, 123456, 3599999]) {
			expect(joinTimeParts(splitTimeMs(value))).toBe(value);
		}
	});

	it('treats negative and non-finite input as zero', () => {
		expect(splitTimeMs(-500)).toEqual({ minutes: 0, seconds: 0, milliseconds: 0 });
		expect(splitTimeMs(Number.NaN)).toEqual({ minutes: 0, seconds: 0, milliseconds: 0 });
	});
});

describe('withFieldValue', () => {
	it('replaces a field and keeps millisecond precision', () => {
		expect(withFieldValue(123456, 'seconds', 5, 180000)).toBe(125456);
		expect(withFieldValue(123456, 'milliseconds', 0, 180000)).toBe(123000);
		expect(withFieldValue(123456, 'minutes', 0, 180000)).toBe(3456);
	});

	it('carries an overflowing typed value into the next field', () => {
		expect(withFieldValue(123456, 'seconds', 75, 600000)).toBe(195456);
		expect(withFieldValue(123456, 'milliseconds', 1500, 600000)).toBe(124500);
		expect(withFieldValue(123456, 'seconds', 75, 180000)).toBe(180000);
	});

	it('clamps typed values to the song duration', () => {
		expect(withFieldValue(1000, 'minutes', 99, 180000)).toBe(180000);
		expect(withFieldValue(5000, 'seconds', -10, 180000)).toBe(0);
	});
});

describe('stepTimeField', () => {
	it('carries seconds 59 -> 0 into minutes', () => {
		expect(stepTimeField(59000, 'seconds', 1, 180000)).toBe(60000);
		expect(splitTimeMs(stepTimeField(59000, 'seconds', 1, 180000))).toEqual({
			minutes: 1,
			seconds: 0,
			milliseconds: 0
		});
	});

	it('carries milliseconds 999 -> 0 into seconds', () => {
		expect(stepTimeField(59999, 'milliseconds', 1, 180000)).toBe(60000);
	});

	it('borrows when stepping down past a boundary', () => {
		expect(stepTimeField(60000, 'seconds', -1, 180000)).toBe(59000);
		expect(stepTimeField(1000, 'milliseconds', -1, 180000)).toBe(999);
	});

	it('supports shift-style coarse steps', () => {
		expect(stepTimeField(59000, 'seconds', 10, 180000)).toBe(69000);
		expect(stepTimeField(60000, 'minutes', -1, 180000)).toBe(0);
	});

	it('clamps at both ends of the song', () => {
		expect(stepTimeField(0, 'milliseconds', -1, 180000)).toBe(0);
		expect(stepTimeField(180000, 'milliseconds', 1, 180000)).toBe(180000);
	});
});

describe('clampTimeMs', () => {
	it('rounds and keeps values inside the song', () => {
		expect(clampTimeMs(12.6, 180000)).toBe(13);
		expect(clampTimeMs(-5, 180000)).toBe(0);
		expect(clampTimeMs(200000, 180000)).toBe(180000);
		expect(clampTimeMs(1000, 0)).toBe(0);
		expect(clampTimeMs(Number.NaN, 180000)).toBe(0);
	});
});

describe('formatPosition', () => {
	it('formats as M:SS.cc', () => {
		expect(formatPosition(0)).toBe('0:00.00');
		expect(formatPosition(123456)).toBe('2:03.45');
		expect(formatPosition(60000)).toBe('1:00.00');
		expect(formatPosition(3599999)).toBe('59:59.99');
	});
});
