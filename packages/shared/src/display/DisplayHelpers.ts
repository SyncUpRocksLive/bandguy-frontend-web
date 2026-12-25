export function msToHMS(ms: number) {
	const sc = ms / 1000;
	const seconds = Math.floor((sc) % 60);
	const minutes = Math.floor((sc / 60) % 60);
	return `${minutes.toLocaleString('en-US', {
		minimumIntegerDigits: 2,
		useGrouping: false
	})}:${seconds.toLocaleString('en-US', {
		minimumIntegerDigits: 2,
		useGrouping: false
	})}`;
}

export function formatBytes(bytes?: number): string {
	if (!bytes || bytes <= 0) return '';

	return bytes >= 1024 * 1024
		? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
		: `${Math.round(bytes / 1024)} KB`;
}
