<script lang="ts">
	import { get } from 'svelte/store';
	import { onMount } from 'svelte';
	import { auth } from '@shared/ui/stores/Auth.svelte';
	import type { LoggedInStatus } from '@shared/services/syncuprocks/auth/Types';
	import { appState } from '@/State.svelte';
	import { peerStore, type Bandmate } from '@/Stores/PeerStore.svelte';
	import { syncStore } from '@/Stores/SyncStore.svelte';
	import { PeerOperationMode, PeerRole, SongPlayStatus } from '@/Types/Types';
	import TopNavBar from '@/Components/NavBar/TopNavBar.svelte';

	export type HeaderStoryScenario =
		| 'host-empty'
		| 'host-bandmates'
		| 'guest-connected'
		| 'guest-waiting';

	interface Props {
		scenario: HeaderStoryScenario;
	}

	let { scenario }: Props = $props();

	const currentUser: LoggedInStatus = {
		isLoggedIn: true,
		userId: 'user-pc',
		userProfileName: 'P C',
		username: 'p1'
	};

	const hostConnection = {
		hostUser: 'user-pc',
		hostUserName: 'P C',
		connectionIdentifier: 'host-current',
		identifier: 'story-jam',
		friendlyName: "P C's Jam",
		timestamp: 0,
		code: 'MMMM',
		tierName: 'Basic',
		clientsPerJam: 5
	};

	const hostSelf: Bandmate = {
		userId: 'user-pc',
		connectionIdentifier: 'host-current',
		username: 'P C',
		role: PeerRole.Leader
	};

	const hostBandmates: Bandmate[] = [
		hostSelf,
		{
			userId: 'user-pc',
			connectionIdentifier: 'guest-headless',
			username: 'P C',
			role: PeerRole.Player
		},
		{
			userId: 'user-alex',
			connectionIdentifier: 'alex-connection',
			username: 'Alex',
			role: PeerRole.Player
		}
	];

	const guestConnection = {
		...hostConnection,
		hostUser: 'user-host',
		hostUserName: 'Host',
		connectionIdentifier: 'host-connection',
		status: 'connected' as const
	};

	const guestBandmates: Bandmate[] = [
		{
			userId: 'user-host',
			connectionIdentifier: 'host-connection',
			username: 'Host',
			role: PeerRole.Leader
		},
		{
			userId: 'user-pc',
			connectionIdentifier: 'guest-current',
			username: 'P C',
			role: PeerRole.Player
		},
		{
			userId: 'user-alex',
			connectionIdentifier: 'alex-connection',
			username: 'Alex',
			role: PeerRole.Player
		}
	];

	onMount(() => {
		const previousUser = auth.user;
		const previousAuthenticated = auth.isAuthenticated;
		const previousConnectionIdentifier = appState.connectionIdentifier;
		const previousPeerState = get(peerStore);
		const previousSyncState = get(syncStore);
		let cancelled = false;

		async function setStoryState() {
			while (auth.isChecking && !cancelled) {
				await new Promise((resolve) => window.setTimeout(resolve, 10));
			}
			if (cancelled) return;

			auth.user = currentUser;
			auth.isAuthenticated = true;
			appState.connectionIdentifier =
				scenario === 'guest-connected' || scenario === 'guest-waiting'
					? 'guest-current'
					: 'host-current';

			const isHost = scenario === 'host-empty' || scenario === 'host-bandmates';
			const isConnectedGuest = scenario === 'guest-connected';
			const bandmates =
				scenario === 'host-empty'
					? [hostSelf]
					: scenario === 'host-bandmates'
						? hostBandmates
						: isConnectedGuest
							? guestBandmates
							: [];

			peerStore.updateState({
				peerMode: isHost ? PeerOperationMode.Host : PeerOperationMode.Guest,
				peerRole: isHost ? PeerRole.Leader : PeerRole.Player,
				peerChannelDetail: {
					...(isHost ? hostConnection : guestConnection),
					status: isConnectedGuest ? 'connected' : 'pending'
				},
				webrtcConnected: isConnectedGuest,
				showConnectionDialog: false,
				connectionHasBeenEstablished: isConnectedGuest,
				connectionStatus: isHost
					? 'host-ready'
					: isConnectedGuest
						? 'online'
						: 'waiting-for-host',
				connectedPeerCount: scenario === 'host-bandmates' ? 2 : 0,
				bandmates
			});
			syncStore.updateState({
				currentSong: undefined,
				songPlayStatus: SongPlayStatus.Stop,
				playbackTimeMilliseconds: 0
			});
		}

		void setStoryState();

		return () => {
			cancelled = true;
			auth.user = previousUser;
			auth.isAuthenticated = previousAuthenticated;
			appState.connectionIdentifier = previousConnectionIdentifier;
			peerStore.updateState(previousPeerState);
			syncStore.updateState(previousSyncState);
		};
	});
</script>

<TopNavBar />
