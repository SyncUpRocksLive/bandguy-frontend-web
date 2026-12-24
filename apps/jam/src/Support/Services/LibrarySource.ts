import type { SetComplete, SetOverview, Track } from '@shared/services/syncuprocks/musician/Types';
import {
	getFilesetDataByVersion,
	getSetComplete,
	getSetsOverview,
	type Result
} from '@shared/services/syncuprocks/musician/Api';
import {
	getSharedFilesetDataByVersion,
	getSharedSetComplete,
	getSharedSetsOverview
} from '@shared/services/syncuprocks/musician/SharedApi';

/**
 * The library views read from. Standalone playback reads the signed-in musician's own library; inside a jam the
 * host's library is read instead, which is what lets a co-leader (or any guest) see the host's available sets.
 *
 * Views and SyncStore only know this port; the orchestrator decides which implementation is active.
 */
export interface LibrarySource {
	/** Identifies the library behind the source, so queries refetch when the active library changes. */
	readonly key: string;

	loadTrack(track: Track): Promise<Result<Blob>>;

	getSetsOverview(): Promise<Result<SetOverview[]>>;

	getSetComplete(setId: number): Promise<Result<SetComplete>>;
}

/** Standalone playback: the signed-in musician's own library. */
export const ownerLibrarySource: LibrarySource = {
	key: 'owner',
	async loadTrack(track) {
		const fileSetId = track.fileSetId;
		if (!fileSetId) return missingFile(track);

		return getFilesetDataByVersion(fileSetId, track.versionNumber);
	},
	getSetsOverview: () => getSetsOverview(),
	getSetComplete: (setId) => getSetComplete(setId, false)
};

/**
 * A jam: the host's library through the shared routes. The ticket is read per call because it rotates during a
 * long jam and the host hands the current one out on every state broadcast.
 */
export function jamLibrarySource(hostUser: string, currentTicket: () => string | undefined): LibrarySource {
	const noTicket = (): Result<never> =>
		({ ok: false, error: new Error(`No jam ticket for host ${hostUser}; the jam library is unavailable`) });

	return {
		key: `jam:${hostUser}`,
		async loadTrack(track) {
			const fileSetId = track.fileSetId;
			if (!fileSetId) return missingFile(track);

			const ticket = currentTicket();
			if (!ticket) return noTicket();

			return getSharedFilesetDataByVersion(hostUser, fileSetId, track.versionNumber, ticket);
		},
		async getSetsOverview() {
			const ticket = currentTicket();
			if (!ticket) return noTicket();

			return getSharedSetsOverview(hostUser, ticket);
		},
		async getSetComplete(setId) {
			const ticket = currentTicket();
			if (!ticket) return noTicket();

			return getSharedSetComplete(hostUser, setId, ticket, false);
		}
	};
}

function missingFile(track: Track): Result<Blob> {
	return { ok: false, error: new Error(`Track '${track.name}' has no stored file`) };
}
