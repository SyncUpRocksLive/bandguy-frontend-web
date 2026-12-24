<script lang="ts">
	import { auth } from '@shared/ui/stores/Auth.svelte';
	import { router } from '@/Router.svelte';
	import { peerStore } from '@/Stores/PeerStore.svelte';
	import { PeerRole } from '@/Types/Types';
	import { appState } from '@/State.svelte';

	let show = $state(false);
	const visibleBandmates = $derived($peerStore.bandmates.filter((bandmate) =>
		bandmate.userId !== auth.user?.userId
		|| bandmate.connectionIdentifier !== appState.connectionIdentifier
	));

	function leaveChannel() {
		setShow(false);
		peerStore.leaveJam();
		router.replace('Guest');
	}

	function setShow(value: boolean) {
		show = value;
	}

	// TODO: On Mount, if we are in guest mode, but not joined to a jam, show the join dialog automatically.
</script>

<button
	class="status-button"
	onclick={() => setShow(!show)}
	title="Guest Status"
	aria-label="Guest status menu"
>
	🎤G
</button>

{#if show}
	<div class="status-overlay" onclick={() => setShow(false)} onkeydown={(e) => { if (e.key === 'Escape') setShow(false); }} role="dialog" aria-modal="true" tabindex="-1">
		<div class="status-popover" onclick={(e) => e.stopPropagation()}>
			<div class="status-header">
				<h4>{$peerStore.peerChannelDetail?.friendlyName ?? '--'}</h4>
				<button onclick={() => setShow(false)} aria-label="Close">&times;</button>
			</div>
			<div class="status-body">
				<p class="current-user">{auth.user?.userProfileName ?? auth.user?.username ?? 'Unknown user'} {$peerStore.peerRole}</p>
				<div class="band-section">
					<strong>Bandmates:</strong>
					{#if visibleBandmates.length > 0}
						<ul class="band-list">
							{#each visibleBandmates as bandmate (`${bandmate.userId}:${bandmate.connectionIdentifier}`)}
								<li class="band-item">
									<span>{bandmate.username} ({bandmate.role})</span>
									{#if bandmate.role === PeerRole.Leader}
										<span class="leader-badge">Leader</span>
									{/if}
								</li>
							{/each}
						</ul>
					{:else}
						<p>No bandmates connected</p>
					{/if}
					<button
						class="leave-button"
						onclick={leaveChannel}
						aria-label="Leave band"
					>
						Leave Jam
					</button>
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

	.band-section {
		margin-bottom: 1rem;
	}

	.band-list {
		list-style: none;
		padding: 0;
		margin: 0.5rem 0 1rem 0;
	}

	.band-item {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 0.5rem 0;
		border-bottom: 1px solid var(--sg-border-subtle);
	}

	.band-item:last-child {
		border-bottom: none;
	}

	.leader-badge {
		background-color: var(--sg-warning);
		color: var(--sg-bg-deep);
		padding: 0.125rem 0.25rem;
		border-radius: 0.25rem;
		font-size: 0.75rem;
		font-weight: bold;
	}

	.leave-button {
		background-color: var(--sg-danger);
		color: white;
		border: none;
		padding: 0.5rem 1rem;
		border-radius: 0.25rem;
		cursor: pointer;
		font-size: 0.875rem;
		transition: background-color 0.2s;
		width: 100%;
	}

	.leave-button:hover {
		background-color: var(--sg-danger-hover);
	}
</style>
