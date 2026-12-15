import { expect, test } from 'vitest';
import {
	createEmptyMarkerCueConfiguration,
	isMarkerCueIdentity,
	parseMarkerCueConfiguration,
	serializeMarkerCueConfiguration,
	validateMarkerCueDocument,
	type MarkerCueMarker
} from '@shared/services/syncuprocks/musician/MarkerCue';

const markers: MarkerCueMarker[] = [
	{ id: 'intro', timeMs: 0, name: 'Intro', color: '#3366CC' },
	{ id: 'verse', timeMs: 500, name: 'Verse 1', color: '#aa22ff' },
	{ id: 'solo', timeMs: 500, name: 'Solo', color: '#000000' },
	{ id: 'outro', timeMs: 1000, name: 'Outro', color: '#FFFFFF' }
];

test('identifies Marker/Cue by format without claiming other Global formats', () => {
	expect(isMarkerCueIdentity({ type: 'Global', format: 'MarkerCue' })).toBe(true);
	expect(isMarkerCueIdentity({ type: 'Vocals', format: 'MarkerCue' })).toBe(true);
	expect(isMarkerCueIdentity({ type: 'Global', format: 'Text' })).toBe(false);
});

test('parses valid markers with equal times and end-of-song boundary', () => {
	const result = parseMarkerCueConfiguration(serializeMarkerCueConfiguration(markers, 1000), 1000);
	expect(result.ok).toBe(true);
	if (result.ok) {
		expect(result.value.markers.map(marker => marker.id)).toEqual(['intro', 'verse', 'solo', 'outro']);
	}
});

test('accepts an empty marker list and rejects malformed JSON', () => {
	expect(parseMarkerCueConfiguration(createEmptyMarkerCueConfiguration(), 1000).ok).toBe(true);
	expect(parseMarkerCueConfiguration('{', 1000)).toEqual({
		ok: false,
		error: 'Marker/Cue configuration must be valid JSON.'
	});
});

test.each([
	[{ schemaVersion: 2, markers: [] }, 1000],
	[{ schemaVersion: 1, markers: [{ ...markers[0], timeMs: 1001 }] }, 1000],
	[{ schemaVersion: 1, markers: [{ ...markers[0], timeMs: '0' }] }, 1000],
	[{ schemaVersion: 1, markers: [{ ...markers[0], name: ' Intro' }] }, 1000],
	[{ schemaVersion: 1, markers: [{ ...markers[0], name: 'Too many chars' }] }, 1000],
	[{ schemaVersion: 1, markers: [{ ...markers[0], color: 'blue' }] }, 1000],
	[{ schemaVersion: 1, markers: [markers[1], markers[0]] }, 1000],
	[{ schemaVersion: 1, markers: [markers[0], { ...markers[0], timeMs: 5 }] }, 1000]
])('rejects invalid marker data', (value, duration) => {
	expect(validateMarkerCueDocument(value, duration)).not.toBeNull();
});
