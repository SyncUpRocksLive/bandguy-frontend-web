import type { ApiResponseBase } from "@shared/services/syncuprocks/Types";

export interface JamChannelDetail {
	hostUser: string;
	hostUserName: string;
	/** Connection currently holding host ownership - guests send their SDP offers here. */
	connectionIdentifier: string;
	identifier: string;
	friendlyName: string;
	timestamp: number;
	code: string;
	tierName: string;
	clientsPerJam: number;
	/** Incremented whenever host ownership moves to a different connection. */
	ownershipEpoch?: number;
	/**
	 * Short-lived read-only grant for the host's library. The host refreshes it from the SSE state snapshot and
	 * distributes changes to guests over the peer data channel.
	 */
	jamTicket?: string;
	jamTicketExpiresAtUtc?: number;
}

export interface JamChannelDetailCreate {
	connectionIdentifier: string;
	friendlyName: string;
	code: string;
}

export interface JamChannelDetailJoin {
	identifier: string;
	code: string;
	connectionIdentifier: string;
}

export class JamChannels {
	static async getChannelList() {
		const response = await fetch(`/api/musician/jam/channel`, { method: "GET", headers: { "Content-Type": "application/json" }});
		const json: ApiResponseBase<JamChannelDetail[]> = await response.json()
		if (!response.ok || !json.success) {
			throw new Error(json.errorMessage ?? `Unable to load jam channels (${response.status})`);
		}

		return json.data ?? [];
	}

	static async createChannel(create: JamChannelDetailCreate) {
		const data = await fetch(`/api/musician/jam/channel/create`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(create)});
		const response: ApiResponseBase<JamChannelDetail> = await data.json()
		return response;
	}

	/**
	 * Join a channel. Ownership is decided by the API from liveness alone: the owning account's join takes host
	 * ownership when the previous host connection is gone, and is delegated to a guest (client-side co-leader) when
	 * that host connection is still live. Callers do not need to declare host intent.
	 */
	static async joinChannel(join: JamChannelDetailJoin) {
		const data = await fetch(`/api/musician/jam/channel/join/${join.identifier}/${join.code}/${join.connectionIdentifier}`, { method: "POST", headers: { "Content-Type": "application/json" }});
		const response: ApiResponseBase<JamChannelDetail> = await data.json()
		return response;
	}

	static openEventStream(join: JamChannelDetailJoin) {
		const url = `/api/musician/jam/channel/join/${encodeURIComponent(join.identifier)}/${encodeURIComponent(join.code)}/${encodeURIComponent(join.connectionIdentifier)}/events`;
		return new EventSource(url);
	}

	static async deleteChannel(identifier: string) {
		await fetch(`/api/musician/jam/channel/delete/${identifier}`, { method: "DELETE", headers: { "Content-Type": "application/json" } });
	}
}
