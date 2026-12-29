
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

/**
 * What a track is for, not what it contains (that is `format`).
 * Legacy instrument values are kept so existing rows keep displaying; they are no longer offered on create.
 */
export enum TrackType {
	Sync = 'Sync',
	Player = 'Player',
	Global = 'Global',
	Guitar = 'Guitar',
	Vocals = 'Vocals',
	RhythmGuitar = 'RhythmGuitar',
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
	fileUploadedAtMsUtc?: number;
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
	totalDataBytes: number;
}

/** Limits the API actually enforces for this account, from its active entitlement. */
export interface MusicianPlanLimits {
	setlists: number;
	songs: number;
	activeJamSessions: number;
	clientsPerJam: number;
	audioTracksPerSong: number;
	audioUploadMegabytes: number;
	audioBitrateKbps: number;
	storageMegabytes: number;
}

export interface MusicianPlan {
	tierName: string;
	limits: MusicianPlanLimits;
	usage: MusicianCurrentUsage;
}
