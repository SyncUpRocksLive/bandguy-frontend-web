<script lang="ts">
	import { auth } from '@shared/ui/stores/Auth.svelte';
	import { LogInfo } from '@shared/services/Logger';
	import { peerStore, type Bandmate } from '@/Stores/PeerStore.svelte';
	import { PeerOperationMode, PeerRole } from '@/Types/Types';

	let show = $state(false);
	const visibleBandmates = $derived($peerStore.bandmates.filter((bandmate) =>
		bandmate.userId !== auth.user?.userId
		|| bandmate.connectionIdentifier !== $peerStore.peerChannelDetail?.connectionIdentifier
	));

	function bootFromBand(bandmate: Bandmate) {
		LogInfo(`Kicking ${bandmate.username} out of band`);
		peerStore.kickMember(bandmate);
		setShow(false);
	}

	function setShow(value: boolean) {
	 	show = value;
	}
</script>

<button
	class="status-button"
	onclick={() => setShow(!show)}
	title="Host Status"
	aria-label="Host status menu"
>
	🎸H
</button>

{#if show}
	<div class="status-overlay" onclick={() => setShow(false)} onkeydown={(e) => { if (e.key === 'Escape') setShow(false); }} role="dialog" aria-modal="true" tabindex="-1">
		<div class="status-popover" onclick={(e) => e.stopPropagation()}>
			<div class="status-header">
				<h4>{$peerStore.peerChannelDetail?.friendlyName ?? '--'} - Code: {$peerStore.peerChannelDetail?.code ?? '--'}</h4>
				<button onclick={() => setShow(false)} aria-label="Close">&times;</button>
			</div>
			<div class="status-body">
				<p class="current-user">{auth.user?.userProfileName ?? auth.user?.username ?? 'Unknown user'} {$peerStore.peerRole}</p>
				<p class="current-user">
					Tier: {$peerStore.peerChannelDetail?.tierName ?? '--'} ·
					{Math.min($peerStore.connectedPeerCount + 1, $peerStore.peerChannelDetail?.clientsPerJam ?? 1)}/{$peerStore.peerChannelDetail?.clientsPerJam ?? '--'} clients
				</p>
				<div class="bandmates-section">
					<strong>Bandmates:</strong>
					{#if visibleBandmates.length > 0}
						<ul class="bandmates-list">
							{#each visibleBandmates as bandmate (`${bandmate.userId}:${bandmate.connectionIdentifier}`)}
								<li class="bandmate-item">
									<span>{bandmate.username} ({bandmate.role})</span>
									{#if $peerStore.peerMode === PeerOperationMode.Host && bandmate.role !== PeerRole.Leader}
										<button
											class="kick-button"
											onclick={() => bootFromBand(bandmate)}
											aria-label="Kick {bandmate.username} out of band"
										>
											Kick out
										</button>
									{/if}
								</li>
							{/each}
						</ul>
					{:else}
						<p>No bandmates connected</p>
					{/if}
				</div>
			</div>
		</div>
	</div>
{/if}

<style>
	.status-button {
		background: none;
		border: none;
		color: var(--sg-text-strong);
		cursor: pointer;
		font-size: 1.5rem;
		padding: 0.5rem;
		border-radius: 0.25rem;
		transition: background-color 0.2s;
	}

	.status-button:hover {
		background-color: var(--sg-border-subtle);
	}

	.status-overlay {
		position: fixed;
		top: 0;
		left: 0;
		width: 100%;
		height: 100%;
		background-color: var(--sg-surface-sunken);
		display: flex;
		justify-content: center;
		align-items: center;
		z-index: 1000;
	}

	.status-popover {
		background: var(--sg-surface-solid);
		color: var(--sg-text);
		border-radius: 0.5rem;
		max-width: 400px;
		width: 90%;
		box-shadow: 0 4px 15px rgba(0, 0, 0, 0.3);
	}

	.status-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 1rem;
		border-bottom: 1px solid var(--sg-border-subtle);
		border-radius: 0.5rem 0.5rem 0 0;
	}

	.status-header h4 {
		margin: 0;
		font-size: 1.1rem;
	}

	.status-header button {
		background: none;
		border: none;
		color: inherit;
		font-size: 1.5rem;
		cursor: pointer;
		padding: 0;
		width: 2rem;
		height: 2rem;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 50%;
		transition: background-color 0.2s;
	}

	.status-header button:hover {
		background-color: var(--sg-border-subtle);
	}

	.status-body {
		padding: 1rem;
	}

	.bandmates-section {
		margin-bottom: 1rem;
	}

	.bandmates-list {
		list-style: none;
		padding: 0;
		margin: 0.5rem 0 0 0;
	}

	.bandmate-item {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 0.5rem 0;
		border-bottom: 1px solid var(--sg-border-subtle);
	}

	.bandmate-item:last-child {
		border-bottom: none;
	}

	.kick-button {
		background-color: var(--sg-danger);
		color: white;
		border: none;
		padding: 0.25rem 0.5rem;
		border-radius: 0.25rem;
		cursor: pointer;
		font-size: 0.875rem;
		transition: background-color 0.2s;
	}

	.kick-button:hover {
		background-color: var(--sg-danger-hover);
	}
</style>
