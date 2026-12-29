import { expect, test } from 'vitest';
import {
	appendEditorTrack,
	hydrateEditorTracks,
	replaceEditorTrack
} from '@shared/parsers/tracks/TrackList';
import {
	isMarkerCueTrack,
	serializeMarkerCueConfiguration,
	type MarkerCueTrack
} from '@shared/parsers/tracks/MarkerCueTrack';
import { TrackType, type Track } from '@shared/services/syncuprocks/musician/Types';

function cueTrack(): Track {
	return {
		id: 1,
		songId: 1,
		name: 'Cue',
		type: TrackType.Global,
		format: 'MarkerCue',
		createdAtMsUtc: 0,
		configuration: serializeMarkerCueConfiguration([
			{ id: '1', timeMs: 0, name: 'Intro', color: '#3366CC' }
		])
	};
}

function textTrack(): Track {
	return {
		id: 2,
		songId: 1,
		name: 'Words',
		type: TrackType.Player,
		format: 'Text',
		createdAtMsUtc: 0,
		configuration: JSON.stringify({ cueLines: { '1': 1 } })
	};
}

test('saving one track keeps unsaved cues and cue links on other tracks', () => {
	let tracks = hydrateEditorTracks([cueTrack(), textTrack()]);
	const cue = tracks.find(isMarkerCueTrack) as MarkerCueTrack;
	const text = tracks.find((track) => track.id === 2)!;

	cue.markers.push({ id: '2', timeMs: 3_000, name: 'Verse', color: '#2A9D8F' });
	cue.hasChanges = true;
	text.configuration = JSON.stringify({ cueLines: { '1': 1, '2': 4 } });

	tracks = replaceEditorTrack(tracks, { ...text, versionNumber: 2 });

	const savedCue = tracks.find(isMarkerCueTrack) as MarkerCueTrack;
	expect(savedCue).toBe(cue);
	expect(savedCue.markers.map((marker) => marker.id)).toEqual(['1', '2']);
	expect(savedCue.hasChanges).toBe(true);
	expect(tracks.find((track) => track.id === 2)?.configuration).toBe(
		JSON.stringify({ cueLines: { '1': 1, '2': 4 } })
	);
});

test('adding a track keeps unsaved cues on the cue track', () => {
	let tracks = hydrateEditorTracks([cueTrack(), textTrack()]);
	const cue = tracks.find(isMarkerCueTrack) as MarkerCueTrack;
	cue.markers.push({ id: '2', timeMs: 3_000, name: 'Verse', color: '#2A9D8F' });
	cue.hasChanges = true;

	tracks = appendEditorTrack(tracks, {
		id: 3,
		songId: 1,
		name: 'Audio',
		type: TrackType.Player,
		format: 'Audio',
		createdAtMsUtc: 0
	});

	const currentCue = tracks.find(isMarkerCueTrack) as MarkerCueTrack;
	expect(currentCue).toBe(cue);
	expect(currentCue.markers).toHaveLength(2);
	expect(currentCue.hasChanges).toBe(true);
});

test('saving the cue track replaces it with the persisted marker state', () => {
	let tracks = hydrateEditorTracks([cueTrack(), textTrack()]);
	const cue = tracks.find(isMarkerCueTrack) as MarkerCueTrack;
	const text = tracks.find((track) => track.id === 2)!;
	cue.markers.push({ id: '2', timeMs: 3_000, name: 'Verse', color: '#2A9D8F' });
	cue.hasChanges = true;

	tracks = replaceEditorTrack(tracks, {
		...cue,
		configuration: serializeMarkerCueConfiguration(cue.markers)
	});

	const savedCue = tracks.find(isMarkerCueTrack) as MarkerCueTrack;
	expect(savedCue).not.toBe(cue);
	expect(savedCue.markers.map((marker) => marker.id)).toEqual(['1', '2']);
	expect(savedCue.hasChanges).toBe(false);
	expect(tracks.find((track) => track.id === 2)).toBe(text);
});
