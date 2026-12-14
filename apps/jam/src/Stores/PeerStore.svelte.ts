import { writable } from "svelte/store";
import { PeerOperationMode, PeerRole, type ISyncUpOrchestrator } from '@/Types/Types';
import type { JamChannelDetail } from '@shared/services/syncuprocks/musician/JamChannels';
import { LogError, LogInfo } from "@shared/services/Logger";

export interface JamChannelConnectionDetail extends JamChannelDetail {
	/** Current link status */
	status: 'connected' | 'pending' | 'disconnected';
}

export interface Bandmate {
	userId: string;
	connectionIdentifier: string;
	username: string;
	role: PeerRole;
}

export type PeerConnectionStatus =
	| 'idle'
	| 'host-ready'
	| 'finding-host'
	| 'getting-sdp'
	| 'connecting'
	| 'online'
	| 'waiting-for-host'
	| 'reconnecting'
	| 'full'
	| 'failed';

export interface PeerStoreItems {
	/** Current connection mode */
	peerMode: PeerOperationMode;
	peerRole: PeerRole;
	peerChannelDetail: JamChannelConnectionDetail | null;
	/** Guest flag: true closes SSE while WebRTC is healthy; false opens/reopens it. */
	webrtcConnected: boolean;
	/** True only until the first guest WebRTC connection succeeds or is cancelled. */
	showConnectionDialog: boolean;
	connectionHasBeenEstablished: boolean;
	connectionStatus: PeerConnectionStatus;
	connectedPeerCount: number;
	bandmates: Bandmate[];
}

/** Peer Store - managing host/guest connections based on peer mode */
function createPeerStore () {
	let orchestrator: ISyncUpOrchestrator | null = null;
	
	const { subscribe, update } = writable<PeerStoreItems>({
		peerMode: PeerOperationMode.None,
		peerRole: PeerRole.Player,
		peerChannelDetail: null,
		webrtcConnected: false,
		showConnectionDialog: false,
		connectionHasBeenEstablished: false,
		connectionStatus: 'idle',
		connectedPeerCount: 0,
		bandmates: []
	});

	function updateState(patch: Partial<PeerStoreItems>) {
		update((state) => {
			return { ...state, ...patch };
		});
	}

	return {
		subscribe,
		updateState,

		/** Initiate Orchestrator - used for remote peer management connectivity in different peer modes. */
		linkOrchestrator: (inst: ISyncUpOrchestrator) => { 
			if (!inst) {
				LogError('Unable to set NULL orchestrator!', 'PeerStore::linkOrchestrator()');
				return;
			}

			LogInfo('Setting orchestrator', 'PeerStore::linkOrchestrator()')
			orchestrator = inst; 
		},
        
        kickMember: (bandmate: Bandmate) => {
			if (bandmate.role === PeerRole.Leader) return;
			orchestrator?.sendCommand('KICK_MEMBER', bandmate);
        },

        /** TODO: Leave the current jam session */
        leaveJam: () => {
            // Validate locally if we are the Host Or Peer Role that allows leaving
            orchestrator?.sendCommand('LEAVE_JAM', { });
			orchestrator?.disconnect();
        },

		/** TODO: Request update of our leader/peer roles status, current song/set/time, and peers */
        requestStatus: () => {
            //orchestrator?.sendCommand('REQ_LEADER', {});
        },
	};
}

/** Single PeerStore Instance */
export const peerStore = createPeerStore();
