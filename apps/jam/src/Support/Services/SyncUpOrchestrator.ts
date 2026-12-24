import { appState } from '@/State.svelte';
import { auth } from '@shared/ui/stores/Auth.svelte';
import { peerStore, type Bandmate, type PeerStoreItems } from '@/Stores/PeerStore.svelte';
import { syncStore, type SyncStoreItems } from '@/Stores/SyncStore.svelte';
import { PeerOperationMode, PeerRole, SongPlayStatus, type ISyncUpOrchestrator } from '@/Types/Types';
import { JamChannels } from '@shared/services/syncuprocks/musician/JamChannels';
import { jamLibrarySource, ownerLibrarySource } from '@/Support/Services/LibrarySource';
import { librarySource } from '@/Stores/LibrarySource.svelte';
import { Messages } from '@shared/services/syncuprocks/musician/MessageQueue';
import {
	MessageDataType,
	type Message,
	type MessageData,
} from '@shared/services/syncuprocks/musician/MessageTypes';
import type { Song } from '@shared/services/syncuprocks/musician/Types';
import { LogError, LogInfo, LogVerbose } from '@shared/services/Logger';

const ICE_SERVERS: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];
const GUEST_RETRY_DELAY_MS = 8000;

interface HostPeer {
	key: string;
	userId: string;
	username: string;
	connectionIdentifier: string;
	sessionId: string;
	phase: 'offer-received' | 'applying-offer' | 'creating-answer' | 'sending-answer' | 'connecting' | 'connected' | 'failed';
	connection: RTCPeerConnection;
	dataChannel?: RTCDataChannel;
	pendingCandidates: RTCIceCandidateInit[];
}

interface GuestPeer {
	sessionId: string;
	connection: RTCPeerConnection;
	dataChannel: RTCDataChannel;
	pendingCandidates: RTCIceCandidateInit[];
	pendingLocalCandidates: RTCIceCandidateInit[];
	offerSent: boolean;
}

interface PlaybackPacket {
	type: 'playback-sync';
	currentSetId: number | null;
	currentSongId: number | null;
	currentSong: Song | null;
	playbackTimeMilliseconds: number;
	songPlayStatus: SongPlayStatus;
}

interface BandRosterPacket {
	type: 'band-roster';
	bandmates: Bandmate[];
}

interface KickPacket {
	type: 'kick';
}

interface JamTicketPacket {
	type: 'jam-ticket';
	token: string;
	expiresAtUtc?: number;
}

/** The short-lived grant for the host's library that this connection currently holds. */
interface JamTicketState {
	token: string;
	hostUserId?: string;
	expiresAtUtc?: number;
}

function parseJamTicketPacket(value: unknown): JamTicketPacket | null {
	if (!isRecord(value) || value.type !== 'jam-ticket' || typeof value.token !== 'string' || value.token.length === 0) {
		return null;
	}
	const expiresAtUtc = typeof value.expiresAtUtc === 'number' ? value.expiresAtUtc : undefined;
	return { type: 'jam-ticket', token: value.token, expiresAtUtc };
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null;
}

function parseBandRosterPacket(value: unknown): BandRosterPacket | null {
	if (!isRecord(value) || value.type !== 'band-roster' || !Array.isArray(value.bandmates)) return null;

	const bandmates: Bandmate[] = [];
	for (const item of value.bandmates) {
		if (!isRecord(item)
			|| typeof item.userId !== 'string'
			|| typeof item.connectionIdentifier !== 'string'
			|| typeof item.username !== 'string'
			|| (item.role !== PeerRole.Leader && item.role !== PeerRole.Player)
		) {
			return null;
		}
		bandmates.push({
			userId: item.userId,
			connectionIdentifier: item.connectionIdentifier,
			username: item.username,
			role: item.role
		});
	}

	return { type: 'band-roster', bandmates };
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
	if (!isRecord(data)) {
		if (type === MessageDataType.Text && typeof data === 'string') return { type, value: data };
		return null;
	}

	switch (type) {
		case MessageDataType.RTCSessionDescription: {
			const sessionId = readProperty(data, 'sessionId');
			const description = readProperty(data, 'description');
			if (typeof sessionId !== 'string' || !isRecord(description) || !isSdpType(description.type)) return null;

			return {
				type,
				value: {
					sessionId,
					description: {
						type: description.type,
						...(typeof description.sdp === 'string' ? { sdp: description.sdp } : {})
					}
				}
			};
		}
		case MessageDataType.RTCIceCandidate: {
			const sessionId = readProperty(data, 'sessionId');
			const candidate = readProperty(data, 'candidate');
			if (typeof sessionId !== 'string' || !isRecord(candidate)) return null;
			if (candidate.candidate !== undefined && typeof candidate.candidate !== 'string') return null;
			if (candidate.sdpMid !== undefined && candidate.sdpMid !== null && typeof candidate.sdpMid !== 'string') return null;
			if (candidate.sdpMLineIndex !== undefined && candidate.sdpMLineIndex !== null && typeof candidate.sdpMLineIndex !== 'number') return null;
			if (candidate.usernameFragment !== undefined && candidate.usernameFragment !== null && typeof candidate.usernameFragment !== 'string') return null;

			return {
				type,
				value: {
					sessionId,
					candidate: {
						...(typeof candidate.candidate === 'string' ? { candidate: candidate.candidate } : {}),
						...(typeof candidate.sdpMid === 'string' || candidate.sdpMid === null ? { sdpMid: candidate.sdpMid } : {}),
						...(typeof candidate.sdpMLineIndex === 'number' || candidate.sdpMLineIndex === null ? { sdpMLineIndex: candidate.sdpMLineIndex } : {}),
						...(typeof candidate.usernameFragment === 'string' || candidate.usernameFragment === null ? { usernameFragment: candidate.usernameFragment } : {})
					}
				}
			};
		}
		case MessageDataType.Text:
			return null;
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

function isSong(value: unknown): value is Song {
	return isRecord(value)
		&& typeof value.id === 'number'
		&& typeof value.musicianId === 'number'
		&& typeof value.name === 'string'
		&& typeof value.durationMilliseconds === 'number'
		&& typeof value.createdAtMsUtc === 'number'
		&& typeof value.setOrder === 'number'
		&& Array.isArray(value.tracks);
}

function isSongPlayStatus(value: unknown): value is SongPlayStatus {
	return value === SongPlayStatus.Play || value === SongPlayStatus.Pause || value === SongPlayStatus.Stop;
}

function parsePlaybackPacket(value: unknown): PlaybackPacket | null {
	if (!isRecord(value) || value.type !== 'playback-sync') return null;
	if (value.currentSetId !== null && typeof value.currentSetId !== 'number') return null;
	if (value.currentSongId !== null && typeof value.currentSongId !== 'number') return null;
	if (value.currentSong !== null && !isSong(value.currentSong)) return null;
	if (typeof value.playbackTimeMilliseconds !== 'number' || !Number.isFinite(value.playbackTimeMilliseconds)) return null;
	if (!isSongPlayStatus(value.songPlayStatus)) return null;

	return {
		type: 'playback-sync',
		currentSetId: value.currentSetId,
		currentSongId: value.currentSongId,
		currentSong: value.currentSong,
		playbackTimeMilliseconds: Math.max(0, value.playbackTimeMilliseconds),
		songPlayStatus: value.songPlayStatus
	};
}

class SyncUpOrchestrator implements ISyncUpOrchestrator {
	private peerOperationMode: PeerOperationMode | null = null;
	private peerState: PeerStoreItems | null = null;
	/** Host whose library SyncStore currently reads; null means the signed-in musician's own library. */
	private trackSourceHostUser: string | null = null;
	/** Jam-scoped grant for the host's library. Adopted from the channel detail, the SSE snapshot or the host. */
	private jamTicket: JamTicketState | null = null;
	private cachedSyncStoreItems: SyncStoreItems | null = null;
	private eventSource: EventSource | null = null;
	private eventStreamKey: string | null = null;
	private eventStreamReady = false;
	private readonly messageListeners = new Set<(message: Message) => void>();
	private readonly hostPeers = new Map<string, HostPeer>();
	private guestPeer: GuestPeer | null = null;
	private guestRetryTimer: number | null = null;
	private lastSyncBroadcastAt = 0;
	private lastBroadcastKey = '';

	constructor() {
		LogInfo('Created - watching peerStore / syncStore', 'SyncUpOrchestrator::constructor()');

		peerStore.subscribe((state) => this.handlePeerState(state));
		syncStore.subscribe((state) => {
			this.cachedSyncStoreItems = { ...state };
			if (this.peerOperationMode === PeerOperationMode.Host) {
				this.broadcastSync(state);
			}
		});
	}

	private handlePeerState(state: PeerStoreItems) {
		this.peerState = state;
		this.syncJamTicket(state);
		this.syncTrackSource(state);
		if (this.peerOperationMode !== state.peerMode) {
			const previousMode = this.peerOperationMode;
			LogInfo(`Peer mode changed from ${previousMode ?? 'uninitialized'} to ${state.peerMode}`, 'SyncUpOrchestrator');
			this.peerOperationMode = state.peerMode;
			this.closeEventStream();
			this.closeAllPeerConnections();

			if (
				(previousMode === PeerOperationMode.Host || previousMode === PeerOperationMode.Guest)
				&& previousMode !== state.peerMode
				&& (state.peerChannelDetail !== null || state.webrtcConnected)
			) {
				peerStore.updateState({
					peerChannelDetail: null,
					webrtcConnected: false,
					showConnectionDialog: false,
					connectionHasBeenEstablished: false,
					connectionStatus: 'idle',
					connectedPeerCount: 0,
					bandmates: []
				});
				return;
			}

			const peerRole = state.peerMode === PeerOperationMode.Guest ? PeerRole.Player : PeerRole.Leader;
			if (state.peerRole !== peerRole) {
				peerStore.updateState({ peerRole });
			}
		}

		this.syncEventStream(state);
	}

	/**
	 * Adopt the grant carried by the channel detail (create, resume, join) and drop it when the channel is gone or
	 * a different host now owns the jam - that host issues its own ticket, which arrives over WebRTC.
	 */
	private syncJamTicket(state: PeerStoreItems) {
		const channel = state.peerChannelDetail;
		if (!channel?.hostUser) {
			this.jamTicket = null;
			return;
		}

		const incoming = channel.jamTicket;
		if (!incoming) {
			// The new host has its own grant; it arrives over WebRTC once guest connections are up.
			if (this.jamTicket && this.jamTicket.hostUserId !== channel.hostUser) {
				this.jamTicket = null;
			}
			return;
		}

		// The detail can lag behind SSE/WebRTC rotations, so only take it when it is not older than what we hold.
		const held = this.jamTicket;
		const incomingExpiresAtUtc = channel.jamTicketExpiresAtUtc ?? 0;
		const newer = !held
			|| held.hostUserId !== channel.hostUser
			|| (held.token !== incoming && incomingExpiresAtUtc >= (held.expiresAtUtc ?? 0));

		if (newer) {
			this.adoptJamTicket(channel.hostUser, incoming, channel.jamTicketExpiresAtUtc);
		}
	}

	/**
	 * Point SyncStore at the library its track bytes come from. Every peer-state path (create, join, resume,
	 * host change, teardown) passes through here, so the store itself never has to know about jams.
	 */
	private syncTrackSource(state: PeerStoreItems) {
		const hostUser = state.peerChannelDetail?.hostUser ?? null;
		if (hostUser === this.trackSourceHostUser) return;

		this.trackSourceHostUser = hostUser;
		const source = hostUser
			? jamLibrarySource(hostUser, () => this.jamTicket?.token)
			: ownerLibrarySource;

		// Playback and the library views read through the same source.
		syncStore.setLibrarySource(source);
		librarySource.set(source);
		LogVerbose(
			hostUser ? `Track reads now use host ${hostUser}'s library` : 'Track reads now use the local library',
			'SyncUpOrchestrator'
		);
	}

	private syncEventStream(state: PeerStoreItems) {
		const channel = state.peerChannelDetail;
		const shouldListen = state.peerMode === PeerOperationMode.Host
			|| (state.peerMode === PeerOperationMode.Guest && !state.webrtcConnected);

		if (!shouldListen) {
			this.closeEventStream();
			return;
		}

		const listenerConnectionIdentifier = state.peerMode === PeerOperationMode.Host
			? channel?.connectionIdentifier
			: channel ? appState.connectionIdentifier : undefined;

		if (!channel || !listenerConnectionIdentifier) {
			this.closeEventStream();
			return;
		}

		if (!channel.identifier || !channel.code) {
			this.closeEventStream();
			LogError('Cannot open channel events without a channel identifier and code', 'SyncUpOrchestrator');
			return;
		}

		const streamKey = `${state.peerMode}:${channel.identifier}:${channel.code}:${listenerConnectionIdentifier}`;
		if (this.eventSource && this.eventStreamKey === streamKey) {
			LogVerbose('Event stream already open for this channel', 'SyncUpOrchestrator');
			return;
		}

		this.closeEventStream();
		const source = JamChannels.openEventStream({
			identifier: channel.identifier,
			code: channel.code,
			connectionIdentifier: listenerConnectionIdentifier
		});

		LogInfo(`Opening event stream for ${channel.friendlyName} as ${state.peerMode}`, 'SyncUpOrchestrator');

		this.eventSource = source;
		this.eventStreamKey = streamKey;
		this.eventStreamReady = false;
		source.onmessage = (event) => this.handleIncomingMessage(source, event.data);
		// Channel state snapshots are named SSE events, so they never reach onmessage.
		source.addEventListener('ready', (event) => this.handleChannelSnapshot(source, (event as MessageEvent<string>).data, 'ready'));
		source.addEventListener('host-changed', (event) => this.handleChannelSnapshot(source, (event as MessageEvent<string>).data, 'host-changed'));
		source.addEventListener('state', (event) => this.handleChannelSnapshot(source, (event as MessageEvent<string>).data, 'state'));
		source.addEventListener('host-ended', (event) => this.handleHostEndedEvent(source, (event as MessageEvent<string>).data));
		source.onopen = () => {
			if (this.eventSource !== source) return;
			if (this.peerState?.peerMode === PeerOperationMode.Guest) {
				LogInfo('Guest connected to signaling; waiting for the channel state before negotiating', 'SyncUpOrchestrator');
			} else {
				LogInfo(`Host signaling stream ready for ${channel.friendlyName}`, 'SyncUpOrchestrator');
			}
		};
		source.onerror = () => {
			if (this.eventSource !== source) return;
			if (source.readyState === EventSource.CLOSED) {
				this.handleJamEnded('signaling stream closed by server');
				return;
			}

			LogInfo(`Jam event stream interrupted (readyState=${source.readyState}); EventSource will retry`, 'SyncUpOrchestrator');
			this.eventStreamReady = false;
			if (this.peerState?.peerMode === PeerOperationMode.Guest && !this.peerState.webrtcConnected) {
				this.updateGuestStatus(this.peerState.connectionHasBeenEstablished ? 'reconnecting' : 'waiting-for-host', false);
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

		LogInfo(
			`SSE received ${this.describeSignal(message.messageData)} from ${message.fromUserId} / ${message.fromUserConnectionIdentifier} for ${message.toUserId} / ${message.toUserConnectionIdentifier}`,
			'SyncUpOrchestrator'
		);
		for (const listener of this.messageListeners) listener(message);
		if (this.peerState?.peerMode === PeerOperationMode.Host) {
			void this.handleHostSignal(message).catch((error: unknown) => {
				LogError(`Unable to process host signaling message: ${error}`, 'SyncUpOrchestrator');
			});
		} else if (this.peerState?.peerMode === PeerOperationMode.Guest) {
			void this.handleGuestSignal(message).catch((error: unknown) => {
				LogError(`Unable to process guest signaling message: ${error}`, 'SyncUpOrchestrator');
			});
		}
	}

	/**
	 * Channel state snapshot (`ready` / `host-changed` / `state`). Guest SSE is a peering-only channel:
	 * `ready` is the authoritative host snapshot for a fresh connection and starts a new offer even when the
	 * host connection is unchanged. Periodic `state` snapshots only re-point when the host or epoch changes.
	 */
	private handleChannelSnapshot(source: EventSource, rawData: string, eventName: 'ready' | 'host-changed' | 'state') {
		if (this.eventSource !== source) return;

		let parsed: unknown;
		try {
			parsed = JSON.parse(rawData);
		} catch (error) {
			LogError(`Unable to parse ${eventName} jam event: ${error}`, 'SyncUpOrchestrator');
			return;
		}

		if (!isRecord(parsed)) {
			LogError(`Received an invalid ${eventName} jam event`, 'SyncUpOrchestrator');
			return;
		}

		const hostConnectionIdentifier = parsed.hostConnectionIdentifier;
		const ownershipEpochRaw = parsed.ownershipEpoch;
		if (typeof hostConnectionIdentifier !== 'string' || hostConnectionIdentifier.length === 0) {
			LogError(`Received a ${eventName} jam event without a host connection identifier`, 'SyncUpOrchestrator');
			return;
		}

		const ownershipEpoch = typeof ownershipEpochRaw === 'number' ? ownershipEpochRaw : 0;

		const jamTicketRaw = parsed.jamTicket;
		const jamTicketExpiresRaw = parsed.jamTicketExpiresAtUtc;
		const snapshotTicket = typeof jamTicketRaw === 'string' ? jamTicketRaw : undefined;
		const snapshotTicketExpiresAtUtc = typeof jamTicketExpiresRaw === 'number' ? jamTicketExpiresRaw : undefined;
		const hostUserRaw = parsed.hostUser;
		const snapshotHostUser = typeof hostUserRaw === 'string' && hostUserRaw.length > 0 ? hostUserRaw : undefined;

		const state = this.peerState;
		const channel = state?.peerChannelDetail;
		if (!state || !channel) return;

		// Keep the current grant regardless of role: the host distributes it, guests may still hold SSE open.
		const ticketChanged = this.adoptJamTicket(snapshotHostUser ?? channel.hostUser, snapshotTicket, snapshotTicketExpiresAtUtc);

		if (state.peerMode === PeerOperationMode.Host) {
			// Ownership facts only. If the snapshot names a different connection, this tab no longer holds host.
			if (hostConnectionIdentifier !== appState.connectionIdentifier) {
				LogError(
					`${eventName}: host ownership moved to connection ${hostConnectionIdentifier} (epoch ${ownershipEpoch}); this connection is no longer the host`,
					'SyncUpOrchestrator'
				);
				this.handleJamEnded('host ownership moved to another connection');
			} else if (eventName !== 'state') {
				LogInfo(`${eventName}: still the host connection (epoch ${ownershipEpoch})`, 'SyncUpOrchestrator');
			} else {
				LogVerbose(`${eventName}: still the host connection (epoch ${ownershipEpoch})`, 'SyncUpOrchestrator');
			}

			if (ticketChanged) {
				LogVerbose(`${eventName}: adopted a refreshed jam ticket`, 'SyncUpOrchestrator');
			}
			return;
		}

		if (state.peerMode !== PeerOperationMode.Guest) return;

		const currentEpoch = channel.ownershipEpoch ?? 0;
		if (ownershipEpoch < currentEpoch) {
			LogVerbose(`${eventName}: ignoring stale host snapshot (epoch ${ownershipEpoch} < ${currentEpoch})`, 'SyncUpOrchestrator');
			return;
		}

		if (eventName === 'ready') {
			this.eventStreamReady = true;
		}

		const hostChanged = channel.connectionIdentifier !== hostConnectionIdentifier || ownershipEpoch !== currentEpoch;
		if (hostChanged) {
			LogInfo(
				`${eventName}: guest re-pointing from host connection ${channel.connectionIdentifier} to ${hostConnectionIdentifier} (epoch ${ownershipEpoch})`,
				'SyncUpOrchestrator'
			);

			peerStore.updateState({
				peerChannelDetail: {
					...channel,
					// Ownership moved: the new host's user id and its grant replace the previous ones, otherwise the
					// shared library reads would keep pointing at the previous host.
					hostUser: snapshotHostUser ?? channel.hostUser,
					connectionIdentifier: hostConnectionIdentifier,
					ownershipEpoch,
					jamTicket: snapshotTicket,
					jamTicketExpiresAtUtc: snapshotTicketExpiresAtUtc
				}
			});
		} else if (eventName === 'ready') {
			LogVerbose(`${eventName}: host connection is ${hostConnectionIdentifier} (epoch ${ownershipEpoch})`, 'SyncUpOrchestrator');
		}

		// `ready` is the authoritative status snapshot for a fresh SSE connection, even when the host
		// connection is unchanged. Periodic `state` events must not restart an in-flight negotiation.
		if (!state.webrtcConnected && (eventName === 'ready' || hostChanged)) {
			void this.startGuestOffer().catch((error: unknown) => {
				LogError(`Unable to negotiate with the host: ${error}`, 'SyncUpOrchestrator');
				this.updateGuestStatus('failed', false);
			});
		}
	}

	private async handleHostSignal(message: Message) {
		if (message.messageData.type === MessageDataType.RTCSessionDescription) {
			const signal = message.messageData.value;
			if (signal.description.type !== 'offer') return;

			const peerKey = `${message.fromUserId}:${message.fromUserConnectionIdentifier}`;
			const existing = this.hostPeers.get(peerKey);
			if (existing?.connection.connectionState === 'connected') {
				LogVerbose(`Ignoring duplicate offer from connected peer ${peerKey}`, 'SyncUpOrchestrator');
				return;
			}
			if (existing) this.closeHostPeer(existing);

			const clientsPerJam = this.peerState?.peerChannelDetail?.clientsPerJam;
			if (typeof clientsPerJam !== 'number' || !Number.isInteger(clientsPerJam) || clientsPerJam < 1) {
				LogError('Cannot accept a guest offer without a valid jam client limit', 'SyncUpOrchestrator');
				return;
			}
			if (this.hostPeers.size >= clientsPerJam - 1) {
				LogInfo(`Rejecting guest offer from ${peerKey}: jam client limit ${clientsPerJam} reached`, 'SyncUpOrchestrator');
				this.sendSignalSafely(message.fromUserId, message.fromUserConnectionIdentifier, {
					type: MessageDataType.Text,
					value: `jam-full:${signal.sessionId}`
				});
				return;
			}

			LogInfo(`Host received SDP offer from ${peerKey} (session ${signal.sessionId})`, 'SyncUpOrchestrator');
			const peer: HostPeer = {
				key: peerKey,
				userId: message.fromUserId,
				username: message.fromUsername,
				connectionIdentifier: message.fromUserConnectionIdentifier,
				sessionId: signal.sessionId,
				phase: 'offer-received',
				connection: new RTCPeerConnection({ iceServers: ICE_SERVERS }),
				pendingCandidates: []
			};
			this.hostPeers.set(peerKey, peer);
			this.setHostPeerPhase(peer, 'applying-offer');
			this.configureHostPeer(peer);

			try {
				LogVerbose(`Host applying remote offer (session ${peer.sessionId})`, 'SyncUpOrchestrator');
				await peer.connection.setRemoteDescription(signal.description);
				LogVerbose(`Host applied remote offer (session ${peer.sessionId})`, 'SyncUpOrchestrator');
				await this.flushCandidates(peer.connection, peer.pendingCandidates, `host session ${peer.sessionId}`);
				this.setHostPeerPhase(peer, 'creating-answer');
				LogVerbose(`Host creating SDP answer (session ${peer.sessionId})`, 'SyncUpOrchestrator');
				const answer = await peer.connection.createAnswer();
				await peer.connection.setLocalDescription(answer);
				const localDescription = peer.connection.localDescription;
				if (!localDescription) throw new Error('WebRTC did not produce a local answer');
				LogInfo(`Host created local SDP answer (session ${peer.sessionId})`, 'SyncUpOrchestrator');

				this.setHostPeerPhase(peer, 'sending-answer');
				await this.sendSignal(
					peer.userId,
					peer.connectionIdentifier,
					{
						type: MessageDataType.RTCSessionDescription,
						value: {
							sessionId: peer.sessionId,
							description: { type: localDescription.type, sdp: localDescription.sdp }
						}
					}
				);
				this.setHostPeerPhase(peer, 'connecting');
			} catch (error) {
				this.setHostPeerPhase(peer, 'failed');
				LogError(`Failed to answer guest WebRTC offer: ${error}`, 'SyncUpOrchestrator');
				this.closeHostPeer(peer);
			}
			return;
		}

		if (message.messageData.type === MessageDataType.RTCIceCandidate) {
			const peerKey = `${message.fromUserId}:${message.fromUserConnectionIdentifier}`;
			const peer = this.hostPeers.get(peerKey);
			if (!peer || peer.sessionId !== message.messageData.value.sessionId) {
				LogVerbose(`Ignoring ICE candidate without a matching host peer session from ${peerKey}`, 'SyncUpOrchestrator');
				return;
			}
			await this.addCandidate(
				peer.connection,
				peer.pendingCandidates,
				message.messageData.value.candidate,
				`host session ${peer.sessionId}`
			);
		}
	}

	private configureHostPeer(peer: HostPeer) {
		this.watchPeerConnection(peer.connection, 'Host', peer.sessionId);
		peer.connection.onicecandidate = (event) => {
			if (this.hostPeers.get(peer.key) !== peer) return;
			if (!event.candidate) {
				LogVerbose(`Host ICE candidate gathering completed (session ${peer.sessionId})`, 'SyncUpOrchestrator');
				return;
			}
			LogVerbose(`Host sending ICE candidate to ${peer.key} (session ${peer.sessionId})`, 'SyncUpOrchestrator');
			this.sendSignalSafely(peer.userId, peer.connectionIdentifier, {
				type: MessageDataType.RTCIceCandidate,
				value: {
					sessionId: peer.sessionId,
					candidate: event.candidate.toJSON()
				}
			});
		};
		peer.connection.ondatachannel = (event) => {
			peer.dataChannel = event.channel;
			LogInfo(`Host received data channel '${event.channel.label}' from ${peer.key} (session ${peer.sessionId})`, 'SyncUpOrchestrator');
			peer.dataChannel.onopen = () => {
				LogInfo(`Host data channel open for ${peer.key} (session ${peer.sessionId})`, 'SyncUpOrchestrator');
				this.broadcastBandmates();
				this.broadcastPlaybackToPeer(peer);
				this.sendJamTicketToPeer(peer);
			};
			peer.dataChannel.onmessage = (messageEvent) => this.handlePlaybackMessage(messageEvent.data, 'host');
			peer.dataChannel.onerror = () => LogError(`Host data channel error for peer ${peer.key}`, 'SyncUpOrchestrator');
			peer.dataChannel.onclose = () => {
				LogInfo(`Host data channel closed for ${peer.key} (session ${peer.sessionId})`, 'SyncUpOrchestrator');
				if (this.hostPeers.get(peer.key) === peer) this.closeHostPeer(peer);
			};
		};
		peer.connection.onconnectionstatechange = () => {
			if (this.hostPeers.get(peer.key) !== peer) return;
			LogInfo(`Host peer ${peer.key} connection state: ${peer.connection.connectionState} (session ${peer.sessionId})`, 'SyncUpOrchestrator');
			if (peer.connection.connectionState === 'connected') {
				this.setHostPeerPhase(peer, 'connected');
				this.updateHostPeerCount();
				this.broadcastBandmates();
			} else if (peer.connection.connectionState === 'failed' || peer.connection.connectionState === 'closed') {
				this.setHostPeerPhase(peer, 'failed');
				this.closeHostPeer(peer);
			} else if (peer.connection.connectionState === 'connecting' || peer.connection.connectionState === 'disconnected') {
				this.setHostPeerPhase(peer, 'connecting');
				this.updateHostPeerCount();
				this.broadcastBandmates();
			} else {
				this.updateHostPeerCount();
			}
		};
	}

	private setHostPeerPhase(peer: HostPeer, phase: HostPeer['phase']) {
		if (peer.phase === phase) return;
		peer.phase = phase;
		LogInfo(`Host peer ${peer.key} negotiation phase: ${phase} (session ${peer.sessionId})`, 'SyncUpOrchestrator');
	}

	private async handleGuestSignal(message: Message) {
		const channel = this.peerState?.peerChannelDetail;
		if (
			!channel
			|| message.fromUserId !== channel.hostUser
			|| message.fromUserConnectionIdentifier !== channel.connectionIdentifier
		) {
			return;
		}

		const peer = this.guestPeer;
		if (!peer) return;

		if (message.messageData.type === MessageDataType.Text) {
			if (message.messageData.value === `jam-full:${peer.sessionId}`) {
				this.clearGuestRetry();
				this.closeGuestPeer();
				this.updateGuestStatus('full', false);
			}
			return;
		}

		if (message.messageData.type === MessageDataType.RTCSessionDescription) {
			const signal = message.messageData.value;
			if (signal.sessionId !== peer.sessionId || signal.description.type !== 'answer') {
				LogVerbose(`Ignoring unmatched guest SDP signal (session ${signal.sessionId})`, 'SyncUpOrchestrator');
				return;
			}

			try {
				LogVerbose(`Guest applying remote SDP answer (session ${peer.sessionId})`, 'SyncUpOrchestrator');
				await peer.connection.setRemoteDescription(signal.description);
				LogInfo(`Guest applied remote SDP answer (session ${peer.sessionId})`, 'SyncUpOrchestrator');
				await this.flushCandidates(peer.connection, peer.pendingCandidates, `guest session ${peer.sessionId}`);
			} catch (error) {
				LogError(`Failed to apply host WebRTC answer: ${error}`, 'SyncUpOrchestrator');
				this.scheduleGuestRetry();
			}
			return;
		}

		if (message.messageData.type === MessageDataType.RTCIceCandidate) {
			const signal = message.messageData.value;
			if (signal.sessionId !== peer.sessionId) {
				LogVerbose(`Ignoring unmatched guest ICE candidate (session ${signal.sessionId})`, 'SyncUpOrchestrator');
				return;
			}
			await this.addCandidate(peer.connection, peer.pendingCandidates, signal.candidate, `guest session ${peer.sessionId}`);
		}
	}

	private async startGuestOffer() {
		const state = this.peerState;
		const channel = state?.peerChannelDetail;
		if (
			!state
			|| state.peerMode !== PeerOperationMode.Guest
			|| !channel
			|| state.webrtcConnected
			|| this.eventSource?.readyState !== EventSource.OPEN
		) {
			return;
		}

		if (typeof RTCPeerConnection === 'undefined') {
			LogError('This browser does not support WebRTC', 'SyncUpOrchestrator');
			this.updateGuestStatus('failed', false);
			return;
		}

		this.clearGuestRetry();
		this.closeGuestPeer();
		this.updateGuestStatus('getting-sdp', false);

		const sessionId = appState.uuid();
		LogInfo(`Guest starting WebRTC negotiation (session ${sessionId})`, 'SyncUpOrchestrator');
		const connection = new RTCPeerConnection({ iceServers: ICE_SERVERS });
		const dataChannel = connection.createDataChannel('jam-sync');
		const peer: GuestPeer = {
			sessionId,
			connection,
			dataChannel,
			pendingCandidates: [],
			pendingLocalCandidates: [],
			offerSent: false
		};
		this.guestPeer = peer;

		this.watchPeerConnection(connection, 'Guest', sessionId);
		LogInfo(`Guest created data channel '${dataChannel.label}' (session ${sessionId})`, 'SyncUpOrchestrator');
		dataChannel.onopen = () => LogInfo(`Guest data channel open (session ${sessionId})`, 'SyncUpOrchestrator');
		dataChannel.onmessage = (event) => this.handlePlaybackMessage(event.data, 'guest');
		dataChannel.onerror = () => LogError('Guest data channel error', 'SyncUpOrchestrator');
		dataChannel.onclose = () => {
			LogInfo(`Guest data channel closed (session ${sessionId})`, 'SyncUpOrchestrator');
			if (this.guestPeer !== peer || this.peerState?.webrtcConnected !== true) return;
			this.updateGuestStatus('reconnecting', false);
			this.scheduleGuestRetry(0);
		};
		connection.onicecandidate = (event) => {
			if (this.guestPeer !== peer) return;
			if (!event.candidate) {
				LogVerbose(`Guest ICE candidate gathering completed (session ${sessionId})`, 'SyncUpOrchestrator');
				return;
			}
			const candidate = event.candidate.toJSON();
			if (!peer.offerSent) {
				peer.pendingLocalCandidates.push(candidate);
				LogVerbose(`Guest queued local ICE candidate #${peer.pendingLocalCandidates.length} (session ${sessionId})`, 'SyncUpOrchestrator');
			} else {
				LogVerbose(`Guest sending ICE candidate (session ${sessionId})`, 'SyncUpOrchestrator');
				this.sendGuestCandidate(channel.hostUser, channel.connectionIdentifier, peer, candidate);
			}
		};
		connection.onconnectionstatechange = () => {
			if (this.guestPeer !== peer) return;
			switch (connection.connectionState) {
				case 'connected':
					LogInfo(`Guest WebRTC connection established (session ${sessionId})`, 'SyncUpOrchestrator');
					this.clearGuestRetry();
					this.updateGuestStatus('online', true);
					break;
				case 'disconnected':
					LogInfo(`Guest WebRTC connection interrupted (session ${sessionId})`, 'SyncUpOrchestrator');
					this.updateGuestStatus('reconnecting', false);
					this.scheduleGuestRetry(3000);
					break;
				case 'failed':
				case 'closed':
					LogError(`Guest WebRTC connection ${connection.connectionState} (session ${sessionId})`, 'SyncUpOrchestrator');
					this.updateGuestStatus('reconnecting', false);
					this.scheduleGuestRetry(0);
					break;
				case 'connecting':
					LogInfo(`Guest WebRTC connection is connecting (session ${sessionId})`, 'SyncUpOrchestrator');
					this.updateGuestStatus('connecting', false);
					break;
			}
		};

		try {
			LogVerbose(`Guest creating SDP offer (session ${sessionId})`, 'SyncUpOrchestrator');
			const offer = await connection.createOffer();
			await connection.setLocalDescription(offer);
			const localDescription = connection.localDescription;
			if (!localDescription) throw new Error('WebRTC did not produce a local offer');
			LogInfo(`Guest created local SDP offer (session ${sessionId})`, 'SyncUpOrchestrator');

			await this.sendSignal(channel.hostUser, channel.connectionIdentifier, {
				type: MessageDataType.RTCSessionDescription,
				value: {
					sessionId,
					description: { type: localDescription.type, sdp: localDescription.sdp }
				}
			});
			LogInfo(`Guest sent SDP offer to host (session ${sessionId})`, 'SyncUpOrchestrator');
			peer.offerSent = true;
			for (const candidate of peer.pendingLocalCandidates.splice(0)) {
				LogVerbose(`Guest sending queued ICE candidate (session ${sessionId})`, 'SyncUpOrchestrator');
				this.sendGuestCandidate(channel.hostUser, channel.connectionIdentifier, peer, candidate);
			}
			this.updateGuestStatus('connecting', false);
			this.scheduleGuestRetry();
		} catch (error) {
			LogError(`Failed to create or send WebRTC offer: ${error}`, 'SyncUpOrchestrator');
			this.updateGuestStatus('waiting-for-host', false);
			this.scheduleGuestRetry();
		}
	}

	private async sendSignal(toUserId: string, toUserConnectionIdentifier: string, data: MessageData) {
		const channel = this.peerState?.peerChannelDetail;
		if (!channel) throw new Error('Cannot signal without an active channel');
		const summary = this.describeSignal(data);
		LogVerbose(`Sending ${summary} to user ${toUserId}`, 'SyncUpOrchestrator');

		await Messages.sendMessage(
			this.peerState?.peerMode === PeerOperationMode.Host
				? channel.connectionIdentifier
				: appState.connectionIdentifier,
			channel.identifier,
			toUserId,
			toUserConnectionIdentifier,
			data
		);
		LogVerbose(`Sent ${summary} to user ${toUserId}`, 'SyncUpOrchestrator');
	}

	private sendSignalSafely(toUserId: string, toUserConnectionIdentifier: string, data: MessageData) {
		void this.sendSignal(toUserId, toUserConnectionIdentifier, data).catch((error: unknown) => {
			LogError(`Failed to send WebRTC signaling message: ${error}`, 'SyncUpOrchestrator');
		});
	}

	private sendGuestCandidate(toUserId: string, toUserConnectionIdentifier: string, peer: GuestPeer, candidate: RTCIceCandidateInit) {
		this.sendSignalSafely(toUserId, toUserConnectionIdentifier, {
			type: MessageDataType.RTCIceCandidate,
			value: { sessionId: peer.sessionId, candidate }
		});
	}

	private async addCandidate(
		connection: RTCPeerConnection,
		pending: RTCIceCandidateInit[],
		candidate: RTCIceCandidateInit,
		context = 'peer'
	) {
		if (!connection.remoteDescription) {
			pending.push(candidate);
			LogVerbose(`Queued remote ICE candidate (${pending.length} pending) for ${context}`, 'SyncUpOrchestrator');
			return;
		}

		try {
			await connection.addIceCandidate(candidate);
			LogVerbose(`Added remote ICE candidate for ${context}`, 'SyncUpOrchestrator');
		} catch (error) {
			LogError(`Failed to add remote ICE candidate for ${context}: ${error}`, 'SyncUpOrchestrator');
		}
	}

	private async flushCandidates(connection: RTCPeerConnection, pending: RTCIceCandidateInit[], context: string) {
		const candidates = pending.splice(0);
		LogVerbose(`Applying ${candidates.length} queued remote ICE candidates for ${context}`, 'SyncUpOrchestrator');
		for (const candidate of candidates) {
			await this.addCandidate(connection, pending, candidate, context);
		}
	}

	private watchPeerConnection(connection: RTCPeerConnection, role: 'Host' | 'Guest', sessionId: string) {
		connection.onsignalingstatechange = () => {
			LogVerbose(`${role} signaling state: ${connection.signalingState} (session ${sessionId})`, 'SyncUpOrchestrator');
		};
		connection.oniceconnectionstatechange = () => {
			LogInfo(`${role} ICE connection state: ${connection.iceConnectionState} (session ${sessionId})`, 'SyncUpOrchestrator');
		};
		connection.onicegatheringstatechange = () => {
			LogVerbose(`${role} ICE gathering state: ${connection.iceGatheringState} (session ${sessionId})`, 'SyncUpOrchestrator');
		};
	}

	private describeSignal(data: MessageData) {
		if (data.type === MessageDataType.RTCSessionDescription) {
			return `SDP ${data.value.description.type} (session ${data.value.sessionId})`;
		}
		if (data.type === MessageDataType.RTCIceCandidate) {
			return `ICE candidate (session ${data.value.sessionId})`;
		}
		return `message ${data.type}`;
	}

	private handlePlaybackMessage(rawData: string | ArrayBuffer | Blob, source: 'host' | 'guest') {
		if (typeof rawData !== 'string') {
			LogError('Received an unsupported WebRTC playback message', 'SyncUpOrchestrator');
			return;
		}

		let parsed: unknown;
		try {
			parsed = JSON.parse(rawData);
		} catch (error) {
			LogError(`Unable to parse WebRTC data-channel message: ${error}`, 'SyncUpOrchestrator');
			return;
		}

		if (source === 'guest' && isRecord(parsed)) {
			if (parsed.type === 'band-roster') {
				const roster = parseBandRosterPacket(parsed);
				if (!roster) {
					LogError('Received an invalid band roster from host', 'SyncUpOrchestrator');
					return;
				}
				LogInfo(`Received band roster with ${roster.bandmates.length} member(s)`, 'SyncUpOrchestrator');
				peerStore.updateState({ bandmates: roster.bandmates });
				return;
			}
			if (parsed.type === 'kick') {
				this.handleGuestKick();
				return;
			}
			if (parsed.type === 'jam-ticket') {
				const ticket = parseJamTicketPacket(parsed);
				if (!ticket) {
					LogError('Received an invalid jam ticket from host', 'SyncUpOrchestrator');
					return;
				}
				const hostUser = this.peerState?.peerChannelDetail?.hostUser;
				if (this.adoptJamTicket(hostUser, ticket.token, ticket.expiresAtUtc)) {
					LogVerbose('Adopted a refreshed jam ticket from the host', 'SyncUpOrchestrator');
				}
				return;
			}
		}

		const packet = parsePlaybackPacket(parsed);
		if (!packet) {
			LogError(`Received an invalid WebRTC ${source} data-channel message`, 'SyncUpOrchestrator');
			return;
		}

		const current = this.cachedSyncStoreItems;
		const songChanged = current?.currentSongId !== packet.currentSongId;
		LogVerbose(
			`Received playback sync: song=${packet.currentSongId ?? 'none'}, status=${packet.songPlayStatus}, time=${Math.round(packet.playbackTimeMilliseconds)}ms`,
			'SyncUpOrchestrator'
		);
		syncStore.updateState({
			currentSetId: packet.currentSetId ?? undefined,
			currentSongId: packet.currentSongId ?? undefined,
			currentSong: packet.currentSong ?? undefined,
			currentSongTracks: songChanged ? undefined : current?.currentSongTracks,
			playbackTimeMilliseconds: packet.playbackTimeMilliseconds,
			songPlayStatus: packet.songPlayStatus
		});

		if (songChanged && packet.currentSong) {
			void syncStore.ensureCurrentSongLoaded();
		}
	}

	private broadcastSync(state: SyncStoreItems, force = false) {
		this.cachedSyncStoreItems = { ...state };
		const key = `${state.currentSetId ?? ''}:${state.currentSongId ?? ''}:${state.songPlayStatus}`;
		const now = performance.now();
		if (!force && key === this.lastBroadcastKey && now - this.lastSyncBroadcastAt < 1000) return;
		this.lastBroadcastKey = key;
		this.lastSyncBroadcastAt = now;

		const packet: PlaybackPacket = {
			type: 'playback-sync',
			currentSetId: state.currentSetId ?? null,
			currentSongId: state.currentSongId ?? null,
			currentSong: state.currentSong ?? null,
			playbackTimeMilliseconds: state.playbackTimeMilliseconds,
			songPlayStatus: state.songPlayStatus
		};
		const payload = JSON.stringify(packet);
		LogVerbose(
			`Broadcasting playback sync to ${this.hostPeers.size} host peer connection(s): song=${packet.currentSongId ?? 'none'}, status=${packet.songPlayStatus}, time=${Math.round(packet.playbackTimeMilliseconds)}ms`,
			'SyncUpOrchestrator'
		);
		for (const peer of this.hostPeers.values()) {
			this.sendPlaybackToPeer(peer, payload);
		}
	}

	private broadcastBandmates() {
		const channel = this.peerState?.peerChannelDetail;
		if (this.peerState?.peerMode !== PeerOperationMode.Host || !channel) return;

		const bandmates: Bandmate[] = [];
		const host = auth.user;
		if (host) {
			bandmates.push({
				userId: host.userId,
				connectionIdentifier: channel.connectionIdentifier,
				username: host.userProfileName,
				role: PeerRole.Leader
			});
		}
		for (const peer of this.hostPeers.values()) {
			if (peer.connection.connectionState !== 'connected' || peer.dataChannel?.readyState !== 'open') continue;
			bandmates.push({
				userId: peer.userId,
				connectionIdentifier: peer.connectionIdentifier,
				username: peer.username,
				role: PeerRole.Player
			});
		}

		peerStore.updateState({ bandmates });
		const payload = JSON.stringify({ type: 'band-roster', bandmates } satisfies BandRosterPacket);
		LogInfo(`Broadcasting band roster with ${bandmates.length} member(s)`, 'SyncUpOrchestrator');
		for (const peer of this.hostPeers.values()) {
			this.sendControlPacket(peer, payload);
		}
	}

	private sendControlPacket(peer: HostPeer, payload: string) {
		if (peer.dataChannel?.readyState !== 'open') return;
		try {
			peer.dataChannel.send(payload);
		} catch (error) {
			LogError(`Failed to send band control message to ${peer.key}: ${error}`, 'SyncUpOrchestrator');
		}
	}

	/** Store a ticket received from the SSE snapshot or the host. True when the token changed. */
	private adoptJamTicket(hostUser: string | undefined, token: string | undefined, expiresAtUtc: number | undefined): boolean {
		if (!token) return false;

		const changed = this.jamTicket?.token !== token;
		this.jamTicket = { token, hostUserId: hostUser, expiresAtUtc };
		if (!changed) return false;

		if (this.peerOperationMode === PeerOperationMode.Host) {
			this.broadcastJamTicket();
		}

		return true;
	}

	private jamTicketPacket(): string | null {
		const ticket = this.jamTicket;
		if (!ticket) return null;
		return JSON.stringify({
			type: 'jam-ticket',
			token: ticket.token,
			expiresAtUtc: ticket.expiresAtUtc
		} satisfies JamTicketPacket);
	}

	private sendJamTicketToPeer(peer: HostPeer) {
		const payload = this.jamTicketPacket();
		if (payload) this.sendControlPacket(peer, payload);
	}

	private broadcastJamTicket() {
		const payload = this.jamTicketPacket();
		if (!payload) return;
		for (const peer of this.hostPeers.values()) {
			this.sendControlPacket(peer, payload);
		}
	}

	private handleGuestKick() {
		LogInfo('Host removed this client from the jam', 'SyncUpOrchestrator');
		this.handleJamEnded('host removed this client');
	}

	private handleHostEndedEvent(source: EventSource, rawData: string) {
		if (this.eventSource !== source) return;

		let reason = 'host-ended';
		try {
			const parsed: unknown = JSON.parse(rawData);
			if (isRecord(parsed) && typeof parsed.reason === 'string' && parsed.reason.length > 0) {
				reason = parsed.reason;
			}
		} catch (error) {
			LogError(`Unable to parse host-ended jam event: ${error}`, 'SyncUpOrchestrator');
		}

		LogInfo(`Jam host ended: ${reason}`, 'SyncUpOrchestrator');
		this.handleJamEnded(reason);
	}

	private handleJamEnded(reason: string) {
		LogInfo(`Jam session ended: ${reason}`, 'SyncUpOrchestrator');
		this.jamTicket = null;
		this.closeEventStream();
		this.closeAllPeerConnections();

		const peerMode = this.peerState?.peerMode;
		peerStore.updateState({
			peerChannelDetail: null,
			webrtcConnected: false,
			showConnectionDialog: false,
			connectionHasBeenEstablished: false,
			connectionStatus: 'idle',
			connectedPeerCount: 0,
			bandmates: [],
			peerRole: peerMode === PeerOperationMode.Host ? PeerRole.Leader : PeerRole.Player
		});
	}

	private broadcastPlaybackToPeer(peer: HostPeer) {
		if (this.cachedSyncStoreItems) {
			this.broadcastSync(this.cachedSyncStoreItems, true);
		}
	}

	private sendPlaybackToPeer(peer: HostPeer, payload: string) {
		if (peer.dataChannel?.readyState !== 'open') return;
		if (peer.dataChannel.bufferedAmount > 256_000) {
			LogVerbose('Skipping playback update because the peer data channel is congested', 'SyncUpOrchestrator');
			return;
		}

		try {
			peer.dataChannel.send(payload);
		} catch (error) {
			LogError(`Failed to send playback state to guest: ${error}`, 'SyncUpOrchestrator');
		}
	}

	private updateGuestStatus(status: PeerStoreItems['connectionStatus'], connected: boolean) {
		if (this.peerState?.peerMode !== PeerOperationMode.Guest) return;
		if (this.peerState.connectionStatus !== status || this.peerState.webrtcConnected !== connected) {
			LogInfo(
				`Guest connection status changed to ${status} (WebRTC connected=${connected})`,
				'SyncUpOrchestrator'
			);
		}
		const patch: Partial<PeerStoreItems> = {
			connectionStatus: status,
			webrtcConnected: connected,
			peerChannelDetail: this.peerState?.peerChannelDetail
				? {
					...this.peerState.peerChannelDetail,
					status: connected ? 'connected' : 'disconnected'
				}
				: null
		};

		if (connected) {
			patch.connectionHasBeenEstablished = true;
			patch.showConnectionDialog = false;
		}
		peerStore.updateState(patch);
	}

	private scheduleGuestRetry(delay = GUEST_RETRY_DELAY_MS) {
		this.clearGuestRetry();
		LogInfo(`Scheduling guest negotiation retry in ${delay}ms`, 'SyncUpOrchestrator');
		this.guestRetryTimer = window.setTimeout(() => {
			this.guestRetryTimer = null;
			const state = this.peerState;
			if (state?.peerMode !== PeerOperationMode.Guest || state.webrtcConnected) return;
			this.updateGuestStatus(state.connectionHasBeenEstablished ? 'reconnecting' : 'waiting-for-host', false);
			if (this.eventSource?.readyState === EventSource.OPEN && this.eventStreamReady) {
				LogInfo('Retrying guest SDP offer', 'SyncUpOrchestrator');
				void this.startGuestOffer().catch((error: unknown) => {
					LogError(`Guest SDP retry failed: ${error}`, 'SyncUpOrchestrator');
					this.updateGuestStatus('failed', false);
				});
			} else {
				LogVerbose('Guest retry deferred until the signaling event stream is ready', 'SyncUpOrchestrator');
			}
		}, delay);
	}

	private clearGuestRetry() {
		if (this.guestRetryTimer === null) return;
		window.clearTimeout(this.guestRetryTimer);
		this.guestRetryTimer = null;
	}

	private closeGuestPeer() {
		if (!this.guestPeer) return;
		LogInfo(
			`Closing guest RTCPeerConnection (state=${this.guestPeer.connection.connectionState}, session ${this.guestPeer.sessionId})`,
			'SyncUpOrchestrator'
		);
		this.guestPeer.connection.onicecandidate = null;
		this.guestPeer.connection.onconnectionstatechange = null;
		this.guestPeer.dataChannel.onmessage = null;
		this.guestPeer.connection.close();
		this.guestPeer = null;
	}

	private closeHostPeer(peer: HostPeer) {
		if (this.hostPeers.get(peer.key) !== peer) return;
		LogInfo(
			`Closing host RTCPeerConnection for ${peer.key} (state=${peer.connection.connectionState}, session ${peer.sessionId})`,
			'SyncUpOrchestrator'
		);
		this.hostPeers.delete(peer.key);
		peer.connection.onicecandidate = null;
		peer.connection.onconnectionstatechange = null;
		peer.connection.ondatachannel = null;
		peer.dataChannel?.close();
		peer.connection.close();
		this.updateHostPeerCount();
		this.broadcastBandmates();
	}

	private closeAllPeerConnections() {
		this.clearGuestRetry();
		this.closeGuestPeer();
		for (const peer of this.hostPeers.values()) {
			peer.connection.onicecandidate = null;
			peer.connection.onconnectionstatechange = null;
			peer.connection.ondatachannel = null;
			peer.dataChannel?.close();
			peer.connection.close();
		}
		this.hostPeers.clear();
	}

	private closeEventStream() {
		if (!this.eventSource) return;
		LogInfo('Closing jam signaling event stream', 'SyncUpOrchestrator');
		this.eventSource.close();
		this.eventSource = null;
		this.eventStreamKey = null;
		this.eventStreamReady = false;
	}

	private updateHostPeerCount() {
		const connectedPeerCount = Array.from(this.hostPeers.values())
			.filter((peer) => peer.connection.connectionState === 'connected')
			.length;
		peerStore.updateState({ connectedPeerCount });
	}

	subscribeToMessages(listener: (message: Message) => void): () => void {
		this.messageListeners.add(listener);
		return () => this.messageListeners.delete(listener);
	}

	sendCommand(cmd: string, payload: unknown): void {
		if (cmd !== 'KICK_MEMBER') {
			LogVerbose(`Ignoring unsupported orchestration command '${cmd}'`, 'SyncUpOrchestrator');
			return;
		}

		if (this.peerState?.peerMode !== PeerOperationMode.Host || !isRecord(payload)) {
			LogError('Cannot kick a bandmate unless hosting a jam', 'SyncUpOrchestrator');
			return;
		}

		const userId = payload.userId;
		const connectionIdentifier = payload.connectionIdentifier;
		if (typeof userId !== 'string' || typeof connectionIdentifier !== 'string') {
			LogError('Cannot kick a bandmate without user and connection identifiers', 'SyncUpOrchestrator');
			return;
		}

		const peer = this.hostPeers.get(`${userId}:${connectionIdentifier}`);
		if (!peer || peer.dataChannel?.readyState !== 'open') {
			LogError(`Cannot kick ${userId}: no connected peer was found`, 'SyncUpOrchestrator');
			return;
		}

		LogInfo(`Kicking bandmate ${peer.username} (${peer.key})`, 'SyncUpOrchestrator');
		void this.kickHostPeer(peer);
	}

	private async kickHostPeer(peer: HostPeer) {
		const channel = peer.dataChannel;
		if (!channel || channel.readyState !== 'open') return;

		try {
			channel.send(JSON.stringify({ type: 'kick' } satisfies KickPacket));
		} catch (error) {
			LogError(`Failed to send kick notification to ${peer.key}: ${error}`, 'SyncUpOrchestrator');
			return;
		}

		if (channel.bufferedAmount > 0) {
			await new Promise<void>((resolve) => {
				let timeout: number | null = null;
				const finish = () => {
					if (timeout !== null) window.clearTimeout(timeout);
					channel.removeEventListener('bufferedamountlow', finish);
					resolve();
				};
				timeout = window.setTimeout(finish, 1500);
				channel.bufferedAmountLowThreshold = 0;
				channel.addEventListener('bufferedamountlow', finish, { once: true });
				if (channel.bufferedAmount === 0) finish();
			});
		}

		this.closeHostPeer(peer);
	}

	disconnect(): void {
		this.closeEventStream();
		this.closeAllPeerConnections();
		this.jamTicket = null;
		peerStore.updateState({
			peerRole: PeerRole.Leader,
			peerChannelDetail: null,
			webrtcConnected: false,
			showConnectionDialog: false,
			connectionHasBeenEstablished: false,
			connectionStatus: 'idle',
			connectedPeerCount: 0,
			bandmates: []
		});
	}
}

export const orchestrator = new SyncUpOrchestrator();
