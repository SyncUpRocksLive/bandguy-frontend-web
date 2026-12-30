import { DRUM_TAB_TRACK_FORMAT } from '@shared/parsers/tracks/DrumTabPattern';

export interface DrumTabConfiguration {
	patternSource?: string;
	patternImporterVersion?: number;
	patternSourceName?: string;
}

export function isDrumTabTrack(track: { format?: string | null }): boolean {
	return (track.format ?? '').toLowerCase() === DRUM_TAB_TRACK_FORMAT.toLowerCase();
}

function configurationObject(raw: string | undefined): Record<string, unknown> {
	if (!raw) return {};

	try {
		const parsed: unknown = JSON.parse(raw);
		return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
			? (parsed as Record<string, unknown>)
			: {};
	} catch {
		return {};
	}
}

export function readDrumTabConfiguration(raw: string | undefined): DrumTabConfiguration {
	const document = configurationObject(raw);
	return {
		patternSource: typeof document.patternSource === 'string' ? document.patternSource : undefined,
		patternImporterVersion: typeof document.patternImporterVersion === 'number' ? document.patternImporterVersion : undefined,
		patternSourceName: typeof document.patternSourceName === 'string' ? document.patternSourceName : undefined
	};
}

/** Merge provenance into the existing configuration so unrelated keys (for example tags) survive. */
export function writeDrumTabConfiguration(
	raw: string | undefined,
	metadata: DrumTabConfiguration
): string {
	const document = configurationObject(raw);

	for (const key of ['patternSource', 'patternImporterVersion', 'patternSourceName'] as const) {
		const value = metadata[key];
		if (value === undefined || value === '') delete document[key];
		else document[key] = value;
	}

	return JSON.stringify(document);
}
