import { describe, expect, it } from 'vitest';
import {
	formatMegabytesWithLimit,
	formatWithLimit,
	storageUsagePercent,
	usagePercent,
	usageTone
} from '@shared/ui/usageLimits';

describe('formatWithLimit', () => {
	it('shows the cap when the plan enforces one', () => {
		expect(formatWithLimit(12, 15)).toBe('12 / 15');
	});

	it('shows only the count when there is no cap for that dimension', () => {
		expect(formatWithLimit(0, undefined)).toBe('0');
	});

	it('treats a zero cap as a cap, not as missing', () => {
		expect(formatWithLimit(0, 0)).toBe('0 / 0');
	});
});

describe('formatMegabytesWithLimit', () => {
	it('shows one decimal below 10 MB', () => {
		expect(formatMegabytesWithLimit(3.4 * 1024 * 1024, 30)).toBe('3.4 / 30 MB');
	});

	it('rounds whole megabytes at 10 MB and above', () => {
		expect(formatMegabytesWithLimit(123.6 * 1024 * 1024, 250)).toBe('124 / 250 MB');
	});

	it('shows only the used value without a cap', () => {
		expect(formatMegabytesWithLimit(0, undefined)).toBe('0.0 MB');
	});
});

describe('usagePercent', () => {
	it('returns a clamped percentage', () => {
		expect(usagePercent(15, 30)).toBe(50);
		expect(usagePercent(60, 30)).toBe(100);
		expect(usagePercent(-5, 30)).toBe(0);
	});

	it('returns zero without a usable cap', () => {
		expect(usagePercent(10, undefined)).toBe(0);
		expect(usagePercent(10, 0)).toBe(0);
	});
});

describe('storageUsagePercent', () => {
	it('converts bytes against a megabyte cap', () => {
		expect(storageUsagePercent(3.4 * 1024 * 1024, 30)).toBeCloseTo(11.33, 2);
	});
});

describe('usageTone', () => {
	it('is green below 60%, yellow from 60%, red from 80%', () => {
		expect(usageTone(0)).toBe('ok');
		expect(usageTone(59.9)).toBe('ok');
		expect(usageTone(60)).toBe('warning');
		expect(usageTone(79.9)).toBe('warning');
		expect(usageTone(80)).toBe('danger');
		expect(usageTone(100)).toBe('danger');
	});
});
