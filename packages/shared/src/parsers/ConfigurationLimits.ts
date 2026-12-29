/** Mirrors backend/SyncUpRocks.Types/ConfigurationLimits.cs. */
export const MAX_SONG_CONFIGURATION_BYTES = 64 * 1024;
export const MAX_TRACK_CONFIGURATION_BYTES = 64 * 1024;

export function configurationBytes(configuration: string | undefined): number {
	return configuration ? new TextEncoder().encode(configuration).length : 0;
}

export function validateConfigurationSize(
	configuration: string | undefined,
	maxBytes: number,
	subject: string
): string | null {
	return configurationBytes(configuration) <= maxBytes
		? null
		: `${subject} configuration is too large (max ${maxBytes / 1024} KB).`;
}
