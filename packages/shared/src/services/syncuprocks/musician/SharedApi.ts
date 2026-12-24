import { LogError } from "@shared/services/Logger";
import type { ApiResponseBase } from "@shared/services/syncuprocks/Types";
import type { SetComplete, SetOverview } from "@shared/services/syncuprocks/musician/Types";
import type { Result } from "@shared/services/syncuprocks/musician/Api";

/** Header carrying the jam ticket the host hands out to its guests. */
export const JAM_TICKET_HEADER = 'X-Jam-Ticket';

/**
 * Read-only library access for jam participants. Every call names the host whose library is being read and
 * presents the jam ticket issued for that jam; the API rejects the request (403) when either does not match.
 */
export const getSharedFilesetDataByVersion = async (
	hostUserId: string,
	filesetId: number,
	fileVersion: number | undefined,
	jamTicket: string | undefined
): Promise<Result<Blob>> => {
	let trackUrl = `/api/musician/shared/${encodeURIComponent(hostUserId)}/file/${filesetId}/data`;

	if (fileVersion !== undefined && fileVersion !== null) {
		trackUrl += `?fileVersion=${fileVersion}`;
	}

	const response = await fetch(trackUrl, { method: 'GET', headers: sharedHeaders(jamTicket) });

	if (response.status !== 200) {
		const errorMsg = `HTTP error ${response.status} for shared file data: host=${hostUserId}, filesetId=${filesetId}, fileVersionId=${fileVersion}`;
		LogError(errorMsg);
		return { ok: false, error: new Error(errorMsg) };
	}

	const data = await response.blob();
	if (!data) {
		const errorMsg = `No data received for shared filesetId=${filesetId}, fileVersionId=${fileVersion}`;
		LogError(errorMsg);
		return { ok: false, error: new Error(errorMsg) };
	}

	return { ok: true, value: data };
};

export const getSharedSetsOverview = (hostUserId: string, jamTicket: string | undefined) =>
	readShared<SetOverview[]>(hostUserId, 'sets/overview', jamTicket, 'sets overview');

export const getSharedSetComplete = (
	hostUserId: string,
	setId: number,
	jamTicket: string | undefined,
	useCache: boolean = true
) => readShared<SetComplete>(
	hostUserId,
	`sets/complete/${setId}${useCache ? '' : '?useCache=false'}`,
	jamTicket,
	`complete set ${setId}`
);

async function readShared<T>(
	hostUserId: string,
	path: string,
	jamTicket: string | undefined,
	context: string
): Promise<Result<T>> {
	const response = await fetch(`/api/musician/shared/${encodeURIComponent(hostUserId)}/${path}`, {
		method: 'GET',
		headers: sharedHeaders(jamTicket)
	});

	let body: ApiResponseBase<T>;
	try {
		body = await response.json();
	} catch {
		const errorMsg = `Unable to parse shared ${context} response (${response.status})`;
		LogError(errorMsg);
		return { ok: false, error: new Error(errorMsg) };
	}

	const data = body.data as T | null | undefined;
	if (!response.ok || !body.success || data === null || data === undefined) {
		const errorMsg = `Shared ${context} failed (${response.status}): ${body.errorMessage ?? 'no data'}`;
		LogError(errorMsg);
		return { ok: false, error: new Error(errorMsg) };
	}

	return { ok: true, value: data };
}

function sharedHeaders(jamTicket: string | undefined): Record<string, string> {
	const headers: Record<string, string> = { 'Content-Type': 'application/json' };
	if (jamTicket) {
		headers[JAM_TICKET_HEADER] = jamTicket;
	}

	return headers;
}
