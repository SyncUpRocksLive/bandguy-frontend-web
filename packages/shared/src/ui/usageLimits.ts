/** "12 / 15" when the account's plan enforces a cap, otherwise just the raw count. */
export const formatWithLimit = (value: number, limit: number | undefined): string =>
	limit === undefined ? `${value}` : `${value} / ${limit}`;
