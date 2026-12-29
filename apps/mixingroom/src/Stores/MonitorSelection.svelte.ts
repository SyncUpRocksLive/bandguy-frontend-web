import { isGlobalCueTrack } from '@shared/parsers/tracks/MarkerCueTrack';
import { STATIC_TEXT_FORMATS } from '@shared/parsers/tracks/TextTrack';
import type { Track } from '@shared/services/syncuprocks/musician/Types';

const MONITORABLE_FORMATS = new Set(['AUDIO', 'LYRIC', 'MARKERCUE', ...STATIC_TEXT_FORMATS]);

/** The global cue track is the timeline itself, not a monitor card. */
export function isMonitorableTrack(track: Pick<Track, 'format' | 'type'>): boolean {
	return !isGlobalCueTrack(track) && MONITORABLE_FORMATS.has((track.format ?? '').toUpperCase());
}

/**
 * Which tracks the Song Monitor is unmuted for. Every track starts unmuted when a song loads; the headphone
 * toggle (or the chip's ×) mutes one, and only the headphone toggle unmutes it again. Selecting a track in the
 * editor never changes this set.
 *
 * Volatile for now: the selection lives for the song editor session, not the account.
 */
class MonitorSelection {
	pinnedIds = $state<number[]>([]);
	collapsedIds = $state<number[]>([]);

	#seenIds = new Set<number>();

	isPinned(trackId: number): boolean {
		return this.pinnedIds.includes(trackId);
	}

	pin(trackId: number) {
		if (this.isPinned(trackId)) return;
		this.pinnedIds = [...this.pinnedIds, trackId];
	}

	unpin(trackId: number) {
		this.pinnedIds = this.pinnedIds.filter((id) => id !== trackId);
	}

	toggle(trackId: number) {
		if (this.isPinned(trackId)) this.unpin(trackId);
		else this.pin(trackId);
	}

	isCollapsed(trackId: number): boolean {
		return this.collapsedIds.includes(trackId);
	}

	toggleCollapsed(trackId: number) {
		if (this.isCollapsed(trackId)) {
			this.collapsedIds = this.collapsedIds.filter((id) => id !== trackId);
		} else {
			this.collapsedIds = [...this.collapsedIds, trackId];
		}
	}

	/** Every track is unmuted the first time it appears; muting is then sticky until the headphone toggle. */
	ensureDefaults(tracks: Track[]) {
		if (tracks.length === 0) return;

		const newlySeen = tracks.filter((track) => !this.#seenIds.has(track.id) && isMonitorableTrack(track));
		for (const track of tracks) this.#seenIds.add(track.id);

		if (newlySeen.length === 0) return;
		this.pinnedIds = [...new Set([...this.pinnedIds, ...newlySeen.map((track) => track.id)])];
	}

	reset() {
		this.pinnedIds = [];
		this.collapsedIds = [];
		this.#seenIds.clear();
	}
}

export const monitorSelection = new MonitorSelection();
