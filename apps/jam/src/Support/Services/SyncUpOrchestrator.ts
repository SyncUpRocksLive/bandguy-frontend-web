import { appState } from '@/State.svelte';
import { peerStore, type PeerStoreItems } from '@/Stores/PeerStore.svelte';
import { syncStore, type SyncStoreItems } from '@/Stores/SyncStore.svelte';
import { PeerOperationMode, PeerRole, type ISyncUpOrchestrator } from '@/Types/Types';
import { JamChannels } from '@shared/services/syncuprocks/musician/JamChannels';
import { MessageDataType, type Message, type MessageData } from '@shared/services/syncuprocks/musician/MessageTypes';
import { LogError, LogInfo, LogVerbose } from '@shared/services/Logger';

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function readProperty(value: Record<string, unknown>, name: string): unknown {
	const pascalName = `${name[0].toUpperCase()}${name.slice(1)}`;
	return value[name] ?? value[pascalName];
}

function isSdpType(value: unknown): value is RTCSdpType {
	return value === 'offer' || value === 'answer' || value === 'pranswer' || value === 'rollback';
}

function parseMessageData(value: unknown): MessageData | null {
	if (!isRecord(value)) return null;

	const type = readProperty(value, 'type');
	const data = readProperty(value, 'value');

	switch (type) {
		case MessageDataType.RTCSessionDescription:
			if (!isRecord(data) || !isSdpType(data.type)) return null;
			return {
				type,
				value: {
					type: data.type,
					...(typeof data.sdp === 'string' ? { sdp: data.sdp } : {})
				}
			};
		case MessageDataType.RTCIceCandidate: {
			if (!isRecord(data)) return null;
			if (data.candidate !== undefined && typeof data.candidate !== 'string') return null;
			if (data.sdpMid !== undefined && data.sdpMid !== null && typeof data.sdpMid !== 'string') return null;
			if (data.sdpMLineIndex !== undefined && data.sdpMLineIndex !== null && typeof data.sdpMLineIndex !== 'number') return null;
			if (data.usernameFragment !== undefined && data.usernameFragment !== null && typeof data.usernameFragment !== 'string') return null;

			return {
				type,
				value: {
					...(typeof data.candidate === 'string' ? { candidate: data.candidate } : {}),
					...(typeof data.sdpMid === 'string' || data.sdpMid === null ? { sdpMid: data.sdpMid } : {}),
					...(typeof data.sdpMLineIndex === 'number' || data.sdpMLineIndex === null ? { sdpMLineIndex: data.sdpMLineIndex } : {}),
					...(typeof data.usernameFragment === 'string' || data.usernameFragment === null ? { usernameFragment: data.usernameFragment } : {})
				}
			};
		}
		case MessageDataType.Text:
			return typeof data === 'string' ? { type, value: data } : null;
		default:
			return null;
	}
}

function parseMessage(value: unknown): Message | null {
	if (!isRecord(value)) return null;

	const toUserId = readProperty(value, 'toUserId');
	const toUserConnectionIdentifier = readProperty(value, 'toUserConnectionIdentifier');
	const fromUserId = readProperty(value, 'fromUserId');
	const fromUserConnectionIdentifier = readProperty(value, 'fromUserConnectionIdentifier');
	const fromUsername = readProperty(value, 'fromUsername');
	const sentUtc = readProperty(value, 'sentUtc');
	const messageData = parseMessageData(readProperty(value, 'messageData'));

	if (
		typeof toUserId !== 'string'
		|| typeof toUserConnectionIdentifier !== 'string'
		|| typeof fromUserId !== 'string'
		|| typeof fromUserConnectionIdentifier !== 'string'
		|| typeof fromUsername !== 'string'
		|| typeof sentUtc !== 'number'
		|| !messageData
	) {
		return null;
	}

	return {
		toUserId,
		toUserConnectionIdentifier,
		fromUserId,
		fromUserConnectionIdentifier,
		fromUsername,
		sentUtc,
		messageData
	};
}

class SyncUpOrchestrator implements ISyncUpOrchestrator {
	private peerOperationMode: PeerOperationMode | null = null;
	private cachedSyncStoreItems: SyncStoreItems | null = null;
	private eventSource: EventSource | null = null;
	private eventStreamKey: string | null = null;
	private readonly messageListeners = new Set<(message: Message) => void>();

	constructor() {
		LogInfo('Created - watching peerStore / syncStore', 'SyncUpOrchestrator::constructor()');

		peerStore.subscribe((state) => this.handlePeerState(state));

		syncStore.subscribe((state) => {
			if (this.peerOperationMode === PeerOperationMode.Host) {
				// TODO send
			}

			this.cachedSyncStoreItems = { ...state };
		});
	}

	private handlePeerState(state: PeerStoreItems) {
		if (this.peerOperationMode !== state.peerMode) {
			const previousMode = this.peerOperationMode;
			this.peerOperationMode = state.peerMode;
			this.closeEventStream();

			if (
				(previousMode === PeerOperationMode.Host || previousMode === PeerOperationMode.Guest)
				&& previousMode !== state.peerMode
				&& (state.peerChannelDetail !== null || state.webrtcConnected)
			) {
				peerStore.updateState({ peerChannelDetail: null, webrtcConnected: false });
				return;
			}

			const peerRole = state.peerMode === PeerOperationMode.Guest ? PeerRole.Player : PeerRole.Leader;
			if (state.peerRole !== peerRole) {
				peerStore.updateState({ peerRole });
				return;
			}
		}

		this.syncEventStream(state);
	}

	private syncEventStream(state: PeerStoreItems) {
		const channel = state.peerChannelDetail;
		const shouldListen = state.peerMode === PeerOperationMode.Host
			|| (state.peerMode === PeerOperationMode.Guest && !state.webrtcConnected);

		if (!shouldListen) {
			this.closeEventStream();
			return;
		}

		let listenerConnectionIdentifier: string | null = null;

		if (state.peerMode === PeerOperationMode.Host && channel) {
			listenerConnectionIdentifier = channel.connectionIdentifier;
		} else if (state.peerMode === PeerOperationMode.Guest && channel) {
			listenerConnectionIdentifier = appState.connectionIdentifier;
		}

		if (!channel || !listenerConnectionIdentifier) {
			this.closeEventStream();
			if (channel && !listenerConnectionIdentifier) {
				LogError('Cannot open channel events without a connection identifier', 'SyncUpOrchestrator');
			}
			return;
		}

		if (!channel.identifier || !channel.code) {
			this.closeEventStream();
			LogError('Cannot open channel events without a channel identifier and code', 'SyncUpOrchestrator');
			return;
		}

		const streamKey = `${state.peerMode}:${channel.identifier}:${channel.code}:${listenerConnectionIdentifier}`;
		if (this.eventSource && this.eventStreamKey === streamKey) {
			LogInfo(`Already listening to jam events for ${channel.friendlyName} (${streamKey})`, 'SyncUpOrchestrator');
			return;
		}

		this.closeEventStream();

		LogInfo(`Opening jam event stream for ${channel.friendlyName} (${streamKey})`, 'SyncUpOrchestrator');
		const source = JamChannels.openEventStream({
			identifier: channel.identifier,
			code: channel.code,
			connectionIdentifier: listenerConnectionIdentifier
		});
		LogVerbose(`Opened jam event stream for ${channel.friendlyName} (${streamKey})`, 'SyncUpOrchestrator');

		this.eventSource = source;
		this.eventStreamKey = streamKey;
		source.onmessage = (event) => this.handleIncomingMessage(source, event.data);
		source.onopen = () => {
			if (this.eventSource === source) {
				LogInfo(`Connected to jam events for ${channel.friendlyName}`, 'SyncUpOrchestrator');
			}
		};
		source.onerror = () => {
			if (this.eventSource === source) {
				LogVerbose(`Jam event stream interrupted; EventSource will retry`, 'SyncUpOrchestrator');
			}
		};
	}

	private handleIncomingMessage(source: EventSource, rawMessage: string) {
		if (this.eventSource !== source) return;

		let parsed: unknown;
		try {
			parsed = JSON.parse(rawMessage);
		} catch (error) {
			LogError(`Unable to parse jam event: ${error}`, 'SyncUpOrchestrator');
			return;
		}

		const message = parseMessage(parsed);
		if (!message) {
			LogError('Received a jam event with an invalid message shape', 'SyncUpOrchestrator');
			return;
		}

		for (const listener of this.messageListeners) {
			listener(message);
		}
	}

	private closeEventStream() {
		if (!this.eventSource) return;

		this.eventSource.close();
		this.eventSource = null;
		this.eventStreamKey = null;
	}

	subscribeToMessages(listener: (message: Message) => void): () => void {
		this.messageListeners.add(listener);
		return () => this.messageListeners.delete(listener);
	}

	private broadcastSync(state: SyncStoreItems) {
		// Only broadcast essential playhead/status data to minimize jitter
		// const packet = {
		//     t: state.playbackTimeMilliseconds,
		//     s: state.songPlayStatus,
		//     sid: state.currentSetId,
		//     id: state.currentSongId,
		//     ts: Date.now() // For drift calculation
		// };
		// this.dataChannel?.send(JSON.stringify(packet));
	}

	sendCommand(cmd: string, payload: any): void {

	}

	disconnect(): void {
		this.closeEventStream();
		peerStore.updateState({
			peerRole: PeerRole.Leader,
			peerChannelDetail: null,
			webrtcConnected: false
		});
	}
}

export const orchestrator = new SyncUpOrchestrator();
