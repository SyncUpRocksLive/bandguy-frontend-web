import { describe, expect, it } from 'vitest';
import { appendEditorTrack, replaceEditorTrack, sortEditorTracks } from '@shared/parsers/tracks/TrackList';
import { TrackType, type Track } from '@shared/services/syncuprocks/musician/Types';

function track(id: number, format = 'Audio'): Track {
	return {
		id,
		songId: 1,
		name: `Track ${id}`,
		type: TrackType.Audio,
		format,
		createdAtMsUtc: 0
	};
}

describe('editor track list', () => {
	it('keeps the created object, so a late upload must replace it rather than mutate it', () => {
		const created = track(1);
		const tracks = appendEditorTrack([], created);

		expect(tracks[0]).toBe(created);

		// The regression: mutating `created` after this point left the editor showing "No audio uploaded", because
		// the object is already inside `$state` and a write that bypasses the proxy does not notify it.
		const uploaded = { ...tracks[0], fileSetId: 42, versionNumber: 3 };
		const replaced = sortEditorTracks(replaceEditorTrack(tracks, uploaded));

		expect(replaced[0]).not.toBe(created);
		expect(replaced[0].fileSetId).toBe(42);
		expect(created.fileSetId).toBeUndefined();
	});

	it('replaces by id and leaves the other tracks alone', () => {
		const first = track(1);
		const second = track(2, 'Lyric');
		const tracks = [first, second];

		const replaced = replaceEditorTrack(tracks, { ...second, name: 'Renamed' });

		expect(replaced[0]).toBe(first);
		expect(replaced[1].name).toBe('Renamed');
		expect(replaced[1]).not.toBe(second);
	});

	it('sorts the cue track first, then by id', () => {
		const sorted = sortEditorTracks([track(9), track(2, 'MarkerCue'), track(4)]);
		expect(sorted.map((entry) => entry.id)).toEqual([2, 4, 9]);
	});
});
