import { asMarkerCueTrack, isMarkerCueTrack, MARKER_CUE_TRACK_FORMAT } from '@shared/parsers/tracks/MarkerCueTrack';
import type { Track } from '@shared/services/syncuprocks/musician/Types';

/** Editor ordering: the shared cue track first, then by track id. */
export function sortEditorTracks(tracks: Track[]): Track[] {
	return [...tracks].sort((left, right) => {
		const leftIsCue = left.format === MARKER_CUE_TRACK_FORMAT;
		const rightIsCue = right.format === MARKER_CUE_TRACK_FORMAT;
		if (leftIsCue !== rightIsCue) return leftIsCue ? -1 : 1;
		return left.id - right.id;
	});
}

/** Fresh API load: parse cue configuration into marker arrays, then sort. */
export function hydrateEditorTracks(tracks: Track[]): Track[] {
	const hydrated = tracks
		.map((track) => (isMarkerCueTrack(track) ? (asMarkerCueTrack(track) ?? track) : track))
		.filter((track): track is Track => !!track);

	return sortEditorTracks(hydrated);
}

/**
 * Replace one saved track without rebuilding the others. Rebuilding a marker track from its persisted
 * configuration would discard cue edits that have not been saved yet.
 */
export function replaceEditorTrack(tracks: Track[], saved: Track): Track[] {
	const hydrated = isMarkerCueTrack(saved) ? (asMarkerCueTrack(saved) ?? saved) : saved;
	return tracks.map((track) => (track.id === hydrated.id ? hydrated : track));
}

/** Append a newly created track while keeping the other in-memory track objects intact. */
export function appendEditorTrack(tracks: Track[], created: Track): Track[] {
	const hydrated = isMarkerCueTrack(created) ? (asMarkerCueTrack(created) ?? created) : created;
	return sortEditorTracks([...tracks, hydrated]);
}
