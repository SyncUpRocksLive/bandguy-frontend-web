
export interface SongOverview {
	id: number;	// Globally unique id of song
	name: string;
	setOrder: number;
    tracks?: number,
	createdAtMsUtc?: number;
	durationMs?: number,
	configuration?: string
}

export interface SetOverview {
	musicianId: number;
	id: number;
	name: string;
	createdAtMsUtc: number;
	songs: SongOverview[];
}

export enum TrackType {
	Guitar = 'Guitar',
	Vocals = 'Vocals',
	RhythmGuitar = 'RhythmGuitar',
	Global = 'Global',
}

export interface Track {
	id: number;
	songId: number;
	fileSetId?: number;
	name: string;
	type: TrackType;
	format: string;
	createdAtMsUtc: number;
	versionNumber?: number;
	configuration?: string;
	fileSizeBytes?: number;
}

export interface Song {
	id: number;
	musicianId: number;
	name: string;
	durationMilliseconds: number;
	createdAtMsUtc: number;
	setOrder: number;
	configuration?: string;
	totalFileSizeBytes?: number;
	tracks: Track[];
}

export interface SetComplete {
	musicianId: number;
	id: number;
	name: string;
	createdAtMsUtc: number;
	songs: Song[];
}

export interface MusicianCurrentUsage {
	songs: number;
	sets: number;
	bands: number;
	totalDataMegabytes: number;
}
