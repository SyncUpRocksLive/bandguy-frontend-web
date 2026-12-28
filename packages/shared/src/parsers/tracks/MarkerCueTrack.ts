import { LogError } from "@shared/services/Logger";
import { TrackType, type Track } from "@shared/services/syncuprocks/musician/Types";

export const MARKER_CUE_TRACK_FORMAT = 'MarkerCue';
export const MARKER_CUE_SCHEMA_VERSION = 1;

export interface CueMarker {
	id: string;
	timeMs: number;
	name: string;
	color: string;
}

export interface MarkerCueDocument {
	schemaVersion: typeof MARKER_CUE_SCHEMA_VERSION;
	markers: CueMarker[];
}

export type MarkerCueParseResult =
	| { ok: true; value: MarkerCueDocument }
	| { ok: false; error: string };

export function isMarkerCueTrack(track: Pick<Track, 'format'>): boolean {
	return track.format === MARKER_CUE_TRACK_FORMAT;
}

/** The song-wide cue track lives in the cue timeline at the top, not in the monitor dock. */
export function isGlobalCueTrack(track: Pick<Track, 'format' | 'type'>): boolean {
	return isMarkerCueTrack(track) && track.type === TrackType.Global;
}

export interface MarkerCueTrack extends Track {
	format: typeof MARKER_CUE_TRACK_FORMAT;
    markers: CueMarker[];
	hasChanges: boolean;
}

export function validateMarkerCueDocument(value: unknown): string | null {
	if (!isRecord(value) || value.schemaVersion !== MARKER_CUE_SCHEMA_VERSION || !Array.isArray(value.markers)) {
		return 'Marker/Cue configuration must have schemaVersion 1 and a markers array.';
	}

	const ids = new Set<string>();
	let previousTime = -1;
	for (const marker of value.markers) {
		if (!isRecord(marker)
			|| typeof marker.id !== 'string'
			|| marker.id.trim() === ''
			|| marker.id.trim() !== marker.id
			|| ids.has(marker.id)) {
			return 'Every marker must have a unique, non-empty id.';
		}
		ids.add(marker.id);

		if (typeof marker.timeMs !== 'number'
			|| !Number.isInteger(marker.timeMs)
			|| marker.timeMs < 0) {
			return 'Marker times must be within the song duration.';
		}

		if (marker.timeMs < previousTime) {
			return 'Markers must be ordered by time.';
		}

		previousTime = marker.timeMs;

		if (typeof marker.name !== 'string'
			|| marker.name.trim() !== marker.name
			|| marker.name.length < 1
			|| marker.name.length > 10) {
			return 'Marker names must be 1 to 10 characters with no surrounding whitespace.';
		}

		if (typeof marker.color !== 'string' || !/^#[0-9a-fA-F]{6}$/u.test(marker.color)) {
			return 'Marker colors must use #RRGGBB format.';
		}
	}

	return null;
}

export function parseMarkerCueConfiguration(configuration: string | undefined): MarkerCueParseResult {
	if (!configuration) return { ok: false, error: 'Marker/Cue configuration is required.' };

	let parsed: unknown;
	try {
		parsed = JSON.parse(configuration);
	} catch (error) {
		if (error instanceof SyntaxError) return { ok: false, error: 'Marker/Cue configuration must be valid JSON.' };

		throw error;
	}

	const validationError = validateMarkerCueDocument(parsed);
	if (validationError) return { ok: false, error: validationError };

	return { ok: true, value: parsed as MarkerCueDocument };
}

export function serializeMarkerCueConfiguration(markers: CueMarker[]): string {
	const document: MarkerCueDocument = {
		schemaVersion: MARKER_CUE_SCHEMA_VERSION,
		markers
	};

	const validationError = validateMarkerCueDocument(document);
	if (validationError) throw new Error(validationError);

	return JSON.stringify(document);
}

export function createEmptyMarkerCueConfiguration(): string {
	return JSON.stringify({ schemaVersion: MARKER_CUE_SCHEMA_VERSION, markers: [] } satisfies MarkerCueDocument);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Converts a Track to a MarkerCueTrack if it is of the correct format. Extending the Track with the markers array. If the track is not of the correct format, returns undefined.
 * @param track The Track to convert.
 * @returns The MarkerCueTrack or undefined if the track is not of the correct format.
 */
export function asMarkerCueTrack(track: Track): MarkerCueTrack | undefined {
    if (!isMarkerCueTrack(track)) {
        LogError(`Track ${track.id} is not a MarkerCue track. Format: ${track.format}`);
        return undefined;
    }

    const parsed = parseMarkerCueConfiguration(track.configuration);
    if (parsed.ok) {
        return { ...track, markers: parsed.value.markers, hasChanges: false } as MarkerCueTrack;
    }

    LogError(`Failed to parse MarkerCue configuration for track ${track.id}: ${parsed.error}`);
    return undefined;
}
