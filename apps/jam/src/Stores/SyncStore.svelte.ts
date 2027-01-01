import { SongPlayStatus } from '@/Types/Types';
import type { Song, Track } from '@shared/services/syncuprocks/musician/Types';
import { writable } from 'svelte/store';
import { CreateSongCache } from '@/Support/Caches/SongCache';
import { LogError, LogInfo, LogVerbose } from '@shared/services/Logger';
import { ownerLibrarySource, type LibrarySource } from '@/Support/Services/LibrarySource';
import { lyricsParser } from '@shared/parsers/lyrics/LyricsFileParser';
import type { Lyric } from '@shared/parsers/lyrics/Lyrics';
import {
	isMarkerCueTrack,
	parseMarkerCueConfiguration,
	type CueMarker
} from '@shared/parsers/tracks/MarkerCueTrack';
import { isStaticTextTrack } from '@shared/parsers/tracks/TextTrack';
import { isAudioTrack } from '@shared/parsers/tracks/AudioTrack';
import { isDrumTabTrack } from '@shared/parsers/tracks/DrumTabTrack';
import { decodeDrumPattern, type DrumPattern } from '@shared/parsers/tracks/DrumTabPattern';

/** Support types of track data */
export type TrackData =
	| { type: 'audio' | 'binary'; content: Blob }
	| { type: 'lyrics'; content: Lyric }
	| { type: 'text'; content: string }
	| { type: 'drumtab'; content: DrumPattern }
	| { type: 'none'; content: undefined };

/** Used for loading the track data */
export interface TrackState {
	id: number;
	loading: boolean,
	error?: string,
	data?: TrackData,
}

/** Optional beat positions support the existing Metronome story fixture only. */
export interface Marker extends CueMarker {
	beat?: number;
}

/** SyncStore handles all aspects of playback (regardless if single jam, or sync'd jam) */
export interface SyncStoreItems {
	/** Currently selected set */
	currentSetId?: number;
	/** Currently selected/playing song */
	currentSongId?: number;
	/** Current song (if any) */
	currentSong?: Song,
	/** Track Data */
	currentSongTracks?: TrackState[];
	/** Song-level cue markers */
	currentSongMarkers?: Marker[];
	/** Current millisecond time of select song */
	playbackTimeMilliseconds: number;
	/** If song is playing */
	songPlayStatus: SongPlayStatus;
}

/** This store handles current song status, modes, tracks, setlists, etc */
function createSyncStore() {
	const songCache = CreateSongCache();

	// Whoever owns the jam context decides where track bytes come from; playback just loads.
	let trackSource: LibrarySource = ownerLibrarySource;

	// Local mirror of the state
	let state: SyncStoreItems;
	let previousStatus: SongPlayStatus;
	let previousSongId: number | undefined;
	let timerId: number | null = null;
	let lastTick: number = 0;

	const { subscribe, update } = writable<SyncStoreItems>({
		currentSetId: undefined,
		currentSongId: undefined,
		currentSong: undefined,
		currentSongTracks: undefined,
		currentSongMarkers: undefined,
		playbackTimeMilliseconds: 0,
		songPlayStatus: SongPlayStatus.Stop
	});

	// Keep the local mirror updated
	const unsubscribe = subscribe((value) => {
		// 1. Detect what changed
		const statusChanged = previousStatus !== value.songPlayStatus;
		const songChanged = previousSongId !== value.currentSongId;

		// 2. Update the mirror and tracker
		state = value;
		previousStatus = value.songPlayStatus;
		previousSongId = value.currentSongId;

		if (!state.currentSong) {
			stopEngine();
			return;
		}

		// 3. Act on the change. The clock stops at end-of-song, so a song change has to restart it.
		if (statusChanged) {
			if (state.songPlayStatus === SongPlayStatus.Play) {
				startEngine();
			} else {
				stopEngine();
			}
		} else if (songChanged && state.songPlayStatus === SongPlayStatus.Play) {
			startEngine();
		}
	});

	function updateState(patch: Partial<SyncStoreItems>) {
		update((state) => {
			const newState = { ...state, ...patch };
			const songChanged = Object.hasOwn(patch, 'currentSong') && patch.currentSong?.id !== state.currentSong?.id;

			if (songChanged && !Object.hasOwn(patch, 'currentSongMarkers')) {
				const markerTracks = (patch.currentSong?.tracks ?? []).filter(isMarkerCueTrack);
				if (markerTracks.length > 1) {
					newState.currentSongMarkers = undefined;
					LogError(`Song ${patch.currentSong?.name} has more than one Marker/Cue track.`);
				} else if (markerTracks.length === 0) {
					newState.currentSongMarkers = undefined;
				} else if (!isMarkerCueTrack(markerTracks[0])) {
					newState.currentSongMarkers = undefined;
					LogError(`Song ${patch.currentSong?.name} has an invalid Marker/Cue track.`);
				} else {
					const parsed = parseMarkerCueConfiguration(markerTracks[0].configuration);
					newState.currentSongMarkers = parsed.ok ? parsed.value.markers : undefined;
				}
			}
			return newState;
		});
	}

	function startEngine() {
		if (timerId) return; // Guard against double-starts
		LogInfo("Engine: Started");
		lastTick = performance.now();
		tick();
	}

	function stopEngine() {
		if (timerId) {
			LogInfo("Engine: Stopped");
			cancelAnimationFrame(timerId);
			timerId = null;
		}
	}

	function tick() {
		const now = performance.now();
		const delta = now - lastTick;
		lastTick = now;

		const nextTime = (state?.playbackTimeMilliseconds ?? 0) + delta;
		const duration = state?.currentSong?.durationMilliseconds;

		// Stop on the song's own end so listeners see a stable "finished" time.
		if (duration !== undefined && nextTime >= duration) {
			update((s) => ({ ...s, playbackTimeMilliseconds: duration }));
			stopEngine();
			return;
		}

		update((s) => ({ ...s, playbackTimeMilliseconds: nextTime }));
		timerId = requestAnimationFrame(tick);
	}

	async function parseBlob(track: Track, blob: Blob, trackState: TrackState): Promise<undefined> {
		try {
			if (isAudioTrack(track)) {
				trackState.data = { type: 'audio', content: blob };
			} else if (track.format === 'Lyric') {
				trackState.data = { type: 'lyrics', content: lyricsParser(await blob.text()) };
			} else if (isStaticTextTrack(track)) {
				trackState.data = { type: 'text', content: await blob.text() };
			} else if (isDrumTabTrack(track)) {
				const decoded = decodeDrumPattern(new Uint8Array(await blob.arrayBuffer()));
				if (!decoded.ok) throw new Error(decoded.error);
				trackState.data = { type: 'drumtab', content: decoded.pattern };
			} else {
				trackState.error = `Unsupported format ${track.format}`;
			}
		} catch (e: any) {
			trackState.error = e.message;
		}
	}

	/** Method to ensure currently selected song has tracks loading. Note, if tracks are loading while current song switches, new tracks will load
	 * and any loading tracks will finish and be cached
	 */
	async function ensureCurrentSongLoaded(options?: { loadAudio?: boolean }) {
		if (!state.currentSong) {
			LogInfo("No song loaded");
			updateState({ currentSongTracks: [] });
			return;
		}

		// Only the audio-owning device (jam host, or a solo device outside a jam) fetches audio.
		// Guests follow the host clock and only need lyric/text/cue tracks for their displays.
		const loadAudio = options?.loadAudio ?? false;
		const tracksToLoad = state.currentSong.tracks.filter(
			track => !isMarkerCueTrack(track) && (loadAudio || !isAudioTrack(track)),
		);
		if (tracksToLoad.length === 0) {
			LogInfo("No song tracks");
			updateState({ currentSongTracks: [] });
			return;
		}

		// TODO: save that we are loading song id, so if jumps around and back, we do not both try to laod same songs

		// Capture current song - and if it changes while we are loading, we may break out early and let other song load
		const song = state.currentSong;

		LogVerbose(`Grabing tracks for '${song.name}' # of tracks = ${song.tracks.length}`);

		// Setup track load status - all are loading
		const tracks: TrackState[] = tracksToLoad.map(track => ({
			id: track.id,
			loading: true,
			data: undefined
		}));
		updateState({ currentSongTracks: tracks });

		const trackMap = new Map(tracks.map(t => [t.id, t]));

		// Svelte only reacts to a new TrackState object; mutating `loading`/`data` in place
		// leaves an already-rendered track block stale (for example, an empty lyric panel).
		const publishTrackState = (trackState: TrackState) => {
			const next = { ...trackState };
			trackMap.set(next.id, next);
			updateState({ currentSongTracks: Array.from(trackMap.values()) });
		};

		await Promise.all(tracksToLoad.map(async (track) => {
			if (song !== state.currentSong) {
				LogInfo("Song changed - skipping loading tracks")
				return;
			}

			const trackState = trackMap.get(track.id)!;
			const isAudio = isAudioTrack(track);

			LogVerbose(`Getting '${song.name}' - track '${track.name}'`);

			// Audio uses the browser HTTP cache (ETag/Expires); keep large blobs out of IndexedDB.
			if (!isAudio && await songCache.exists(song.id, track.id, track.versionNumber!)) {
				const songBlob = await songCache.get(song.id, track.id, track.versionNumber!);

				if (song !== state.currentSong) {
					LogInfo("Song changed - skipping loading tracks")
					return;
				}

				if (songBlob) {
					LogVerbose(`Song '${song.name}' - track '${track.name}' - returned from cache`);
					trackState.loading = false;
					await parseBlob(track, songBlob.data, trackState);
					publishTrackState(trackState);
					return;
				}
			}

			if (song !== state.currentSong) {
				LogInfo("Song changed - skipping loading tracks")
				return;
			}

			// Load from the active source; cache non-audio tracks locally.
			const data = await trackSource.loadTrack(track);
			trackState.loading = false;

			if (data.ok) {
				LogVerbose(`Song '${song.name}' - track '${track.name}' - returned from web`);

				if (!isAudio) {
					await songCache.put({
						songId: song.id,
						trackId: track.id,
						version: track.versionNumber!,
						format: track.format,
						timestamp: Date.now(),
						data: data.value,
					});
				}

				await parseBlob(track, data.value, trackState);

			} else {
				trackState.error = data.error.message;
			}

			if (song !== state.currentSong) {
				LogInfo("Song changed - skipping loading tracks")
				return;
			}

			publishTrackState(trackState);
		}));

		LogVerbose("Completed grabbing tracks");
	}

	return {
		subscribe,
		updateState,
		ensureCurrentSongLoaded,
		setLibrarySource: (source: LibrarySource) => {
			trackSource = source;
		}
	};
}

/** Single SyncStore Instance */
export const syncStore = createSyncStore();
