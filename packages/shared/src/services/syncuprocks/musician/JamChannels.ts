import type { ApiResponseBase } from "@shared/services/syncuprocks/Types";

export interface JamChannelDetail {
	hostUser: string;
	hostUserName: string;
	connectionIdentifier: string;
	identifier: string;
	friendlyName: string;
	timestamp: number;
	code: string;
	tierName: string;
	clientsPerJam: number;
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
		const data = await fetch(`/api/musician/jam/channel`, { method: "GET", headers: { "Content-Type": "application/json" }});
		const json: ApiResponseBase<JamChannelDetail[]> = await data.json()
		return json.data!;
	}

	static async createChannel(create: JamChannelDetailCreate) {
		const data = await fetch(`/api/musician/jam/channel/create`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(create)});
		const response: ApiResponseBase<JamChannelDetail> = await data.json()
		return response;
	}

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
