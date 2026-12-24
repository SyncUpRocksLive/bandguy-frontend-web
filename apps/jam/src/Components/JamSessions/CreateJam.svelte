<script lang="ts">
	import { createMutation, createQuery } from '@tanstack/svelte-query';
	import { auth } from "@shared/ui/stores/Auth.svelte";
	import { peerStore } from "@/Stores/PeerStore.svelte";
	import { JamChannels, type JamChannelDetail } from '@shared/services/syncuprocks/musician/JamChannels';
	import { LogError, LogInfo, LogObject } from '@shared/services/Logger';
	import { onMount } from 'svelte';
	import { PeerOperationMode, PeerRole } from '@/Types/Types';
	import { appState } from '@/State.svelte';

	let joinCode = $state('');
	let channelName = $state('');
	let validationError = $state('');
	let toast = $state('');

	// Query for available channels
	const channelsQuery = createQuery(() => ({
		queryKey: ['channel.list.create'],
		queryFn: async () => {
			LogInfo('Fetching user channel list...', 'JamJoin');
			const channels = await JamChannels.getChannelList();

			return channels
				.filter((k) => k.hostUser === auth.user?.userId)
				.sort((a, b) => a.timestamp - b.timestamp);
		},
		// TODO: Refresh does not seem to happen when a channel is created or deleted and we navigate back to this page. Need to investigate why.
		// These refetch settings are not working as expected. The query is not being refetched when the component is mounted or when the window regains focus.
		refetchInterval: 30000,
		refetchOnMount: true,
		refetchOnWindowFocus: true,
		refetchOnReconnect: true,
		enabled: !!auth.user,
	}));

	function showToast(message: string) {
		toast = message;

		setTimeout(() => {
			toast = '';
		}, 3000);
	}

	const mutation = createMutation(() => ({
		mutationFn: async () => {
			return await JamChannels.createChannel({
				connectionIdentifier: appState.connectionIdentifier,
				friendlyName: channelName,
				code: joinCode
			});
		},

		onSuccess: (res) => {
			LogInfo(`Channel Created`, 'CreateJam');

			if (!res.success || !res.data) {
				showToast(`Failed to create channel: ${res.errorMessage ?? 'Unknown error'}`);
				return;
			}

			const channel = res.data;

			peerStore.updateState({
				peerChannelDetail: {
					...channel,
					status: 'connected'
				},
				peerRole: PeerRole.Leader,
				peerMode: PeerOperationMode.Host,
				webrtcConnected: false,
				showConnectionDialog: false,
				connectionStatus: 'host-ready',
				connectedPeerCount: 0
			});

			validationError = '';

			channelsQuery.refetch();
		},

		onError: (err) => {
			LogError(`Failed to create channel: ${err}`, 'CreateJam');
		}
	}));

	function createChannel() {
		if (mutation.isPending) return;

		validationError = '';

		if (!channelName.trim()) {
			validationError = 'Please enter a Jam Name.';
			showToast(validationError);
			return;
		}

		if (!joinCode.trim()) {
			validationError = 'Please enter an Entry Code.';
			showToast(validationError);
			return;
		}

		mutation.mutate();
	}

	async function reconnectChannel(channel: JamChannelDetail) {
		LogInfo(`Reconnecting to channel: ${channel.friendlyName}`, 'CreateJam');

		try {
			const response = await JamChannels.joinChannel({
				identifier: channel.identifier,
				code: channel.code,
				connectionIdentifier: appState.connectionIdentifier
			});

			if (!response.success || !response.data) {
				showToast(`Failed to resume channel: ${response.errorMessage ?? 'Unknown error'}`);
				return;
			}

			const resumedChannel = response.data;
			if (!resumedChannel.connectionIdentifier) {
				LogError('Resume response did not include the host connection identifier', 'CreateJam');
				showToast('Could not reconnect to this jam. Please try again.');
				return;
			}

			// Host intent can be delegated: when the existing host connection is still live it keeps ownership
			// (take-over is never forced). The owner account then resumes as co-leader instead.
			const isHost = resumedChannel.connectionIdentifier === appState.connectionIdentifier;
			if (!isHost) {
				LogInfo(`Host session for ${resumedChannel.friendlyName} is still active; resuming as co-leader`, 'CreateJam');
				showToast('Reconnected to jam as co-leader (host session is still active)');
			}

			peerStore.updateState({
				peerChannelDetail: {
					...resumedChannel,
					status: isHost ? 'connected' : 'pending'
				},
				peerRole: PeerRole.Leader,
				peerMode: isHost ? PeerOperationMode.Host : PeerOperationMode.Guest,
				webrtcConnected: false,
				showConnectionDialog: false,
				connectionStatus: isHost ? 'host-ready' : 'waiting-for-host',
				connectedPeerCount: 0
			});

			validationError = '';
		} catch (error) {
			LogError(`Failed to resume channel: ${error}`, 'CreateJam');
			showToast(`Error trying to resume channel: ${error}`);
		}
	}

	async function stopChannel(channel: JamChannelDetail) {
		await JamChannels.deleteChannel(channel.identifier);
		if ($peerStore.peerChannelDetail?.identifier === channel.identifier) {
			peerStore.leaveJam();
		}
		channelsQuery.refetch();
	}

	onMount(() => {
		channelName = auth.user
			? `${auth.user.username}'s Jam`
			: 'My Jam';
	});
</script>

<div class="band-join-container">

	<div class="band-header">
		<p class="band-title">Jam Channel</p>
	</div>

	<div class="band-content">

		<section class="create-section">

			<h3>New Jam</h3>

			<div class="field">
				<label for="jam-name">Name</label>

				<input
					id="jam-name"
					type="text"
					autocomplete="off"
					autocorrect="off"
					autocapitalize="off"
					spellcheck="false"
					bind:value={channelName}
					class="code-input"
					placeholder="Saturday Night Jam"
					onkeydown={(e) => e.key === 'Enter' && createChannel()}
				/>
			</div>

			<div class="field">
				<label for="entry-code">Entry Code</label>

				<input
					id="entry-code"
					type="text"
					autocomplete="off"
					autocorrect="off"
					autocapitalize="off"
					spellcheck="false"
					value={joinCode}
					oninput={(event) => {
						const input = event.currentTarget;
						const cursor = input.selectionStart ?? input.value.length;
						const sanitized = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
						const sanitizedCursor = input.value.slice(0, cursor).toUpperCase().replace(/[^A-Z0-9]/g, '').length;

						input.value = sanitized;
						input.setSelectionRange(sanitizedCursor, sanitizedCursor);
						joinCode = sanitized;
					}}
					class="code-input"
					placeholder="ROCK2026"
					onkeydown={(e) => e.key === 'Enter' && createChannel()}
				/>
			</div>

			{#if validationError}
				<div class="validation-error">
					⚠ {validationError}
				</div>
			{/if}

			{#if mutation.isError}
				<div class="validation-error">
					⚠ {mutation.error.message}
				</div>
			{/if}

			<button
				class="code-submit"
				onclick={createChannel}
			>
				{#if mutation.isPending}
					<span class="spinner"></span>
				{:else}
					Start Jam
				{/if}
			</button>

		</section>

		<!-- Existing Channels -->

		<section class="channel-section">

			<h3>Resume Existing Jam</h3>

			{#if channelsQuery.isLoading}
				<div class="empty-state">
					Loading...
				</div>
			{:else if channelsQuery.isError}
				<div class="empty-state">
					Failed to load jam channels.
				</div>
			{:else if channelsQuery && channelsQuery.isSuccess && channelsQuery.data.length === 0}
				<div class="empty-state">
					No active jam channels.
				</div>
			{:else}
				{#each channelsQuery.data as channel}

					<div class="channel-card">

						<div class="channel-info">
							<div class="channel-name">
								🎵 {channel.friendlyName}
							</div>

							<div class="channel-code">
								Code: {channel.code} : {channel.identifier}
							</div>
						</div>

						<div class="channel-actions">

							<button
								class="secondary"
								onclick={() => reconnectChannel(channel)}
							>
								{#if channel.connectionIdentifier === appState.connectionIdentifier}
									Resume
								{:else}
									Take Over
								{/if}
							</button>

							<button
								class="danger"
								onclick={() => stopChannel(channel)}
							>
								End
							</button>

						</div>

					</div>

				{/each}

			{/if}

		</section>

	</div>

</div>

{#if toast}
<div class="toast">
    ⚠ {toast}
</div>
{/if}

<style>

.band-join-container {
	display: flex;
	flex-direction: column;
	height: 100%;
	background: var(--sg-surface-sunken);
	color: var(--sg-text-strong);
	overflow: hidden;
}

.band-header {
	background: var(--sg-surface-hover);
	padding: .6rem;
	text-align: center;
}

.band-title {
	margin: 0;
	font-weight: bold;
	color: var(--sg-text-strong);
}

.band-content {
	flex: 1;
	display: flex;
	flex-direction: column;
	overflow: hidden;
	padding: 1rem;
	gap: 1rem;
}

/* ---------- Create Section ---------- */

.create-section {
	flex: 0 0 auto;

	display: flex;
	flex-direction: column;
	gap: .75rem;

	padding: 1rem;

	background: var(--sg-surface);
	border: 1px solid var(--sg-border-subtle);
	border-radius: .5rem;
}

.field {
	display: flex;
	flex-direction: column;
	gap: .35rem;
}

label {
	font-size: .9rem;
	font-weight: 600;
	color: var(--sg-text);
}

.code-input {
	padding: .65rem;
	font-size: 1rem;

	background: var(--sg-surface-sunken);
	color: var(--sg-text-strong);

	border: 1px solid var(--sg-border-subtle);
	border-radius: .35rem;
}

.code-input::placeholder {
	color: var(--sg-text-muted);
}

.code-input:focus {
	outline: none;
	border-color: var(--sg-accent);
}

.validation-error {
	padding: .75rem;

	background: var(--ed-danger-bg);
	border: 1px solid var(--sg-danger);
	border-radius: .35rem;

	color: var(--sg-danger);
}

.code-submit {
	align-self: flex-end;

	min-width: 180px;

	padding: .75rem 1rem;

	border: none;
	border-radius: .35rem;

	background: var(--sg-success);
	color: var(--sg-text-strong);

	cursor: pointer;
}

.code-submit:hover:not(:disabled) {
	background: var(--sg-success-hover);
}

.code-submit:disabled {
	opacity: .5;
	cursor: not-allowed;
}

/* ---------- Channel List ---------- */

.channel-section {
	flex: 1;
	min-height: 0;

	display: flex;
	flex-direction: column;
	gap: .75rem;

	overflow-y: auto;

	padding-top: .75rem;
	border-top: 1px solid var(--sg-border-subtle);
}

.channel-card {
	display: flex;
	justify-content: space-between;
	align-items: center;
	gap: 1rem;

	padding: .85rem;

	background: var(--sg-surface);
	border: 1px solid var(--sg-border-subtle);
	border-radius: .5rem;
}

.channel-name {
	font-weight: bold;
	margin-bottom: .2rem;
}

.channel-code {
	font-size: .9rem;
	color: var(--sg-text-muted);
}

.channel-actions {
	display: flex;
	gap: .5rem;
	flex-shrink: 0;
}

.secondary,
.danger {
	border: none;
	border-radius: .35rem;
	padding: .55rem .9rem;
	color: var(--sg-text-strong);
	cursor: pointer;
}

.secondary {
	background: var(--sg-accent);
}

.secondary:hover {
	background: var(--sg-accent-hover);
}

.danger {
	background: var(--sg-danger);
}

.danger:hover {
	background: var(--sg-danger-hover);
}

.empty-state {
	padding: 2rem;
	text-align: center;
	color: var(--sg-text-muted);
	font-style: italic;
}

/* ---------- Spinner ---------- */

.spinner {
	display: inline-block;
	width: 1rem;
	height: 1rem;

	border: 2px solid var(--sg-border-subtle);
	border-top-color: var(--sg-text-strong);
	border-radius: 50%;

	animation: spin .8s linear infinite;
}

.toast {
    position: fixed;
    bottom: 20px;
    left: 50%;
    transform: translateX(-50%);

    background: var(--sg-surface-solid);
    color: var(--sg-text-strong);

    padding: .75rem 1.25rem;

    border-radius: .5rem;

    box-shadow: 0 4px 12px rgba(0,0,0,.35);

    z-index: 1000;
}

@keyframes spin {
	to {
		transform: rotate(360deg);
	}
}

/* ---------- Mobile ---------- */

@media (max-width: 700px) {

	.channel-card {
		flex-direction: column;
		align-items: stretch;
	}

	.channel-actions {
		width: 100%;
	}

	.channel-actions button {
		flex: 1;
	}

	.code-submit {
		width: 100%;
		align-self: stretch;
	}
}

</style>
