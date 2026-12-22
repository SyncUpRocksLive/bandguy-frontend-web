import { expect, test } from 'vitest';
import {
	createEmptyMarkerCueConfiguration,
	isMarkerCueTrack,
	parseMarkerCueConfiguration,
	serializeMarkerCueConfiguration,
	validateMarkerCueDocument,
	type CueMarker
} from '@shared/parsers/tracks/MarkerCueTrack';

const markers: CueMarker[] = [
	{ id: 'intro', timeMs: 0, name: 'Intro', color: '#3366CC' },
	{ id: 'verse', timeMs: 500, name: 'Verse 1', color: '#aa22ff' },
	{ id: 'solo', timeMs: 500, name: 'Solo', color: '#000000' },
	{ id: 'outro', timeMs: 1000, name: 'Outro', color: '#FFFFFF' }
];

test('identifies Marker/Cue by format without claiming other formats', () => {
	expect(isMarkerCueTrack({ format: 'MarkerCue' })).toBe(true);
	expect(isMarkerCueTrack({ format: 'MarkerCue' })).toBe(true);
	expect(isMarkerCueTrack({ format: 'Text' })).toBe(false);
});

test('parses valid markers with equal times and end-of-song boundary', () => {
	const result = parseMarkerCueConfiguration(serializeMarkerCueConfiguration(markers));
	expect(result.ok).toBe(true);
	if (result.ok) {
		expect(result.value.markers.map(marker => marker.id)).toEqual(['intro', 'verse', 'solo', 'outro']);
	}
});

test('accepts an empty marker list and rejects malformed JSON', () => {
	expect(parseMarkerCueConfiguration(createEmptyMarkerCueConfiguration()).ok).toBe(true);
	expect(parseMarkerCueConfiguration('{')).toEqual({
		ok: false,
		error: 'Marker/Cue configuration must be valid JSON.'
	});
	expect(parseMarkerCueConfiguration(undefined)).toEqual({
		ok: false,
		error: 'Marker/Cue configuration is required.'
	});
});

test('serialisation refuses documents that break the schema', () => {
	expect(() => serializeMarkerCueConfiguration([markers[1], markers[0]])).toThrow(/ordered by time/i);
	expect(serializeMarkerCueConfiguration([markers[0], markers[1]])).toContain('"schemaVersion":1');
});

test.each([
	[{ schemaVersion: 2, markers: [] }],
	[{ schemaVersion: 1, markers: [{ ...markers[0], timeMs: '0' }] }],
	[{ schemaVersion: 1, markers: [{ ...markers[0], name: ' Intro' }] }],
	[{ schemaVersion: 1, markers: [{ ...markers[0], name: 'Too many chars' }] }],
	[{ schemaVersion: 1, markers: [{ ...markers[0], color: 'blue' }] }],
	[{ schemaVersion: 1, markers: [markers[1], markers[0]] }],
	[{ schemaVersion: 1, markers: [markers[0], { ...markers[0], timeMs: 5 }] }],
	[{ schemaVersion: 1, markers: [{ ...markers[0], id: '' }] }],
	[{ schemaVersion: 1, markers: [{ ...markers[0], timeMs: -1 }] }]
])('rejects invalid marker data', (value) => {
	expect(validateMarkerCueDocument(value)).not.toBeNull();
});

test('accepts a well-formed document', () => {
	expect(validateMarkerCueDocument({ schemaVersion: 1, markers })).toBeNull();
});
