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
	import AppVersionInfo from '@shared/ui/components/AppVersionInfo.svelte';
	import TopNavBadge from './TopNavBadge.svelte';
	import FullscreenMode from './FullscreenMode.svelte';
	import ThemeSwitcher from '@shared/ui/components/ThemeSwitcher.svelte';
	import { themeStore } from '@/theme.svelte';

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
				<ThemeSwitcher store={themeStore} />
				<Configuration />
				<FullscreenMode />
		{/snippet}

		{#snippet profile()}
			<UserProfile />
		{/snippet}

		{#snippet footer()}
			<AppVersionInfo />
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
		color: var(--sg-text);
		font-size: 0.8rem;
		white-space: nowrap;
	}

	.connection-status.online {
		color: var(--sg-success);
	}

	.connection-status.offline {
		color: var(--sg-danger);
	}

	.connection-overlay {
		position: fixed;
		inset: 0;
		z-index: 2000;
		display: grid;
		place-items: center;
		padding: 1rem;
		background: var(--sg-surface-sunken);
	}

	.connection-dialog {
		width: min(100%, 28rem);
		padding: 1.5rem;
		border: 1px solid var(--sg-border-subtle);
		border-radius: 0.75rem;
		background: var(--sg-surface-solid);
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
		color: var(--sg-accent);
	}

	.connection-help {
		color: var(--sg-text);
	}

	.cancel-connection {
		margin-top: 1rem;
		padding: 0.65rem 1.25rem;
		border: 0;
		border-radius: 0.4rem;
		background: var(--sg-danger);
		color: white;
		cursor: pointer;
	}
</style>
