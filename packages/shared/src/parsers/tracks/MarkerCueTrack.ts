import { LogError } from "@shared/services/Logger";
import { MARKER_CUE_TRACK_FORMAT, CueMarker, parseMarkerCueConfiguration, isMarkerCueTrack, serializeMarkerCueConfiguration } from "@shared/services/syncuprocks/musician/MarkerCue";
import { Track } from "@shared/services/syncuprocks/musician/Types";

export interface MarkerCueTrack extends Track {
	format: typeof MARKER_CUE_TRACK_FORMAT;
    markers: CueMarker[];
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
        return { ...track, markers: parsed.value.markers } as MarkerCueTrack;
    }

    LogError(`Failed to parse MarkerCue configuration for track ${track.id}: ${parsed.error}`);
    return undefined;
}

export function updateMarkerCueTrackConfiguration(track: MarkerCueTrack) {
    track.configuration = serializeMarkerCueConfiguration(track.markers);
}
