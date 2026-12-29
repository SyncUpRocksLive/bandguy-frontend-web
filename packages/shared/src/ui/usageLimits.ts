/** "12 / 15" when the account's plan enforces a cap, otherwise just the raw count. */
export const formatWithLimit = (value: number, limit: number | undefined): string =>
	limit === undefined ? `${value}` : `${value} / ${limit}`;

const MEBIBYTE = 1024 * 1024;

/** "3.4 / 30 MB" - one decimal below 10 MB, whole MB above it. */
export const formatMegabytesWithLimit = (bytes: number, limitMegabytes: number | undefined): string => {
	const megabytes = Math.max(0, bytes) / MEBIBYTE;
	const used = megabytes < 10 ? megabytes.toFixed(1) : `${Math.round(megabytes)}`;
	return limitMegabytes === undefined ? `${used} MB` : `${used} / ${limitMegabytes} MB`;
};

/** Clamped percentage (0-100) for a usage meter. Missing or zero caps read as 0%. */
export const usagePercent = (value: number, limit: number | undefined): number => {
	if (limit === undefined || limit <= 0) return 0;
	return Math.min(100, Math.max(0, (value / limit) * 100));
};

/** Converts byte usage against a megabyte cap into a 0-100 percentage. */
export const storageUsagePercent = (bytes: number, limitMegabytes: number | undefined): number =>
	usagePercent(Math.max(0, bytes) / MEBIBYTE, limitMegabytes);

export type UsageTone = 'ok' | 'warning' | 'danger';

/** Green below 60%, yellow from 60%, red from 80%. */
export const usageTone = (percent: number): UsageTone => {
	if (percent >= 80) return 'danger';
	if (percent >= 60) return 'warning';
	return 'ok';
};
