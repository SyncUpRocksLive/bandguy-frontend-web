import { describe, expect, it } from 'vitest';
import { formatWithLimit } from '@shared/ui/usageLimits';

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
