<script lang="ts">
	import { auth } from "@shared/ui/stores/Auth.svelte";
	import SharedAppHeader from "@shared/ui/components/SharedAppHeader.svelte";
	import type { HeaderNavigationItem } from "@shared/ui/components/HeaderNavigation";
	import { router } from '@/Router.svelte';
	import { syncStore } from '@/Stores/SyncStore.svelte';
	import { peerStore } from "@/Stores/PeerStore.svelte"
	import { PeerOperationMode, PeerRole, SongPlayStatus } from '@/Types/Types';
	import Configuration from './Configuration.svelte';
	import HostModeStatus from './HostModeStatus.svelte';
	import GuestModeStatus from './GuestModeStatus.svelte';
	import UserProfile from '@shared/ui/components/UserProfile.svelte';
	import TopNavBadge from './TopNavBadge.svelte';
	import FullscreenMode from './FullscreenMode.svelte';

	let connectionLabel = $derived.by(() => {
		if ($peerStore.peerMode === PeerOperationMode.Host) {
			return $peerStore.connectedPeerCount > 0
				? `Hosting · ${$peerStore.connectedPeerCount} online`
				: 'Hosting · Waiting for peers';
		}

		switch ($peerStore.connectionStatus) {
			case 'finding-host': return 'Finding host…';
			case 'getting-sdp': return 'Getting SDP…';
			case 'connecting': return 'Offline · Connecting';
			case 'online': return 'Online';
			case 'waiting-for-host': return 'Offline · Waiting for host';
			case 'reconnecting': return 'Offline · Reconnecting';
			case 'full': return 'Jam is full';
			case 'failed': return 'Offline';
			default: return 'Offline';
		}
	});

	const navigation = $derived.by(() => {
		const homeLink = router.linkTo('Home');
		const items: HeaderNavigationItem[] = [
			{ label: 'JAM', href: homeLink.href, onclick: homeLink.onclick },
			{ label: 'MIXING ROOM', href: '/mixingroom' }
		];

		if ($peerStore.peerMode !== PeerOperationMode.None) {
			items.push({
				label: '< BACK',
				href: '#',
				onclick: (event) => {
					event.preventDefault();
					router.back();
				}
			});
		}

		return items;
	});

	function cancelConnection() {
		peerStore.leaveJam();
		router.replace('Guest');
	}
</script>

{#if auth.user}
	<SharedAppHeader {navigation}>
		{#snippet center()}
			{#if $syncStore.songPlayStatus !== SongPlayStatus.Stop}
				<TopNavBadge />
			{/if}
		{/snippet}

		{#snippet actions()}
				{#if $peerStore.peerChannelDetail}
					<span
						class="connection-status"
						class:online={$peerStore.connectionStatus === 'online' || $peerStore.peerMode === PeerOperationMode.Host}
						class:offline={$peerStore.peerMode === PeerOperationMode.Guest && $peerStore.connectionStatus !== 'online'}
						aria-live="polite"
					>
						{connectionLabel}
					</span>
					{#if $peerStore.peerRole === PeerRole.Leader}
						<HostModeStatus />
					{:else}
						<GuestModeStatus />
					{/if}
				{/if}
				<Configuration />
				<FullscreenMode />
		{/snippet}

		{#snippet profile()}
			<UserProfile />
		{/snippet}
	</SharedAppHeader>

	{#if $peerStore.showConnectionDialog && $peerStore.peerChannelDetail}
		<div class="connection-overlay" role="presentation">
			<div class="connection-dialog" role="dialog" aria-modal="true" aria-labelledby="connection-title" tabindex="-1">
				<h2 id="connection-title">Connecting to {$peerStore.peerChannelDetail.friendlyName}</h2>
				<p class="connection-step" aria-live="polite">{connectionLabel}</p>
				{#if $peerStore.connectionStatus === 'waiting-for-host'}
						<p class="connection-help">The host is not available yet. We’ll keep trying.</p>
				{:else if $peerStore.connectionStatus === 'full'}
						<p class="connection-help">This jam has reached its client limit.</p>
				{/if}
				<button class="cancel-connection" onclick={cancelConnection}>Cancel</button>
			</div>
		</div>
	{/if}
{/if}

<style>
	.connection-status {
		color: #cbd5e1;
		font-size: 0.8rem;
		white-space: nowrap;
	}

	.connection-status.online {
		color: #86efac;
	}

	.connection-status.offline {
		color: #fca5a5;
	}

	.connection-overlay {
		position: fixed;
		inset: 0;
		z-index: 2000;
		display: grid;
		place-items: center;
		padding: 1rem;
		background: rgba(0, 0, 0, 0.72);
	}

	.connection-dialog {
		width: min(100%, 28rem);
		padding: 1.5rem;
		border: 1px solid rgba(255, 255, 255, 0.18);
		border-radius: 0.75rem;
		background: #1e293b;
		color: white;
		text-align: center;
		box-shadow: 0 1rem 3rem rgba(0, 0, 0, 0.4);
	}

	.connection-dialog h2 {
		margin: 0;
		font-size: 1.25rem;
	}

	.connection-step {
		margin: 1rem 0 0;
		color: #bfdbfe;
	}

	.connection-help {
		color: #cbd5e1;
	}

	.cancel-connection {
		margin-top: 1rem;
		padding: 0.65rem 1.25rem;
		border: 0;
		border-radius: 0.4rem;
		background: #dc2626;
		color: white;
		cursor: pointer;
	}
</style>
