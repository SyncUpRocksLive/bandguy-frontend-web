export const MARKER_CUE_TRACK_TYPE = 'Global';
export const MARKER_CUE_TRACK_FORMAT = 'MarkerCue';
export const MARKER_CUE_SCHEMA_VERSION = 1;

export interface MarkerCueMarker {
	id: string;
	timeMs: number;
	name: string;
	color: string;
}

export interface MarkerCueDocument {
	schemaVersion: typeof MARKER_CUE_SCHEMA_VERSION;
	markers: MarkerCueMarker[];
}

export type MarkerCueParseResult =
	| { ok: true; value: MarkerCueDocument }
	| { ok: false; error: string };

export interface MarkerCueTrackLike {
	type: string;
	format: string;
	configuration?: string;
}

export function isMarkerCueTrack(track: MarkerCueTrackLike): boolean {
	return track.type === MARKER_CUE_TRACK_TYPE && track.format === MARKER_CUE_TRACK_FORMAT;
}

export function isMarkerCueIdentity(track: MarkerCueTrackLike): boolean {
	return track.format === MARKER_CUE_TRACK_FORMAT;
}

export function validateMarkerCueDocument(value: unknown, durationMilliseconds: number): string | null {
	if (!Number.isInteger(durationMilliseconds) || durationMilliseconds < 0) {
		return 'Song duration must be a non-negative integer.';
	}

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
			|| marker.timeMs < 0
			|| marker.timeMs > durationMilliseconds) {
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

export function parseMarkerCueConfiguration(
	configuration: string | undefined,
	durationMilliseconds: number
): MarkerCueParseResult {
	if (!configuration) {
		return { ok: false, error: 'Marker/Cue configuration is required.' };
	}

	let parsed: unknown;
	try {
		parsed = JSON.parse(configuration);
	} catch (error) {
		if (error instanceof SyntaxError) {
			return { ok: false, error: 'Marker/Cue configuration must be valid JSON.' };
		}
		throw error;
	}

	const validationError = validateMarkerCueDocument(parsed, durationMilliseconds);
	if (validationError) {
		return { ok: false, error: validationError };
	}

	return { ok: true, value: parsed as MarkerCueDocument };
}

export function serializeMarkerCueConfiguration(
	markers: MarkerCueMarker[],
	durationMilliseconds: number
): string {
	const document: MarkerCueDocument = {
		schemaVersion: MARKER_CUE_SCHEMA_VERSION,
		markers
	};
	const validationError = validateMarkerCueDocument(document, durationMilliseconds);
	if (validationError) {
		throw new Error(validationError);
	}
	return JSON.stringify(document);
}

export function createEmptyMarkerCueConfiguration(): string {
	return JSON.stringify({ schemaVersion: MARKER_CUE_SCHEMA_VERSION, markers: [] } satisfies MarkerCueDocument);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}
