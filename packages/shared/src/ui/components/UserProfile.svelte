<script lang="ts">
	import { tick } from 'svelte';
	import { auth } from '@shared/ui/stores/Auth.svelte';
	import { getCurrentUsage } from '@shared/services/syncuprocks/musician/Api';
	import { friendlyRoles } from '@shared/services/syncuprocks/auth/Roles';
	import type { MusicianCurrentUsage } from '@shared/services/syncuprocks/musician/Types';

	let roles = $derived(friendlyRoles(auth.roles));
	let show = $state(false);
	let trigger = $state<HTMLButtonElement | null>(null);
	let accountLink = $state<HTMLAnchorElement | null>(null);
	let currentUsage = $state<MusicianCurrentUsage | null>(null);
	let usageLoading = $state(false);
	let usageError = $state('');
	let usageRequestId = 0;

	async function refreshUsage() {
		const requestId = ++usageRequestId;
		usageLoading = true;
		usageError = '';

		try {
			const result = await getCurrentUsage();
			if (requestId !== usageRequestId) return;

			if (result.ok) {
				currentUsage = result.value;
			} else {
				currentUsage = null;
				usageError = result.error.message;
			}
		} catch (error) {
			if (requestId !== usageRequestId) return;
			currentUsage = null;
			usageError = error instanceof Error ? error.message : 'Unable to load current usage.';
		} finally {
			if (requestId === usageRequestId)
				usageLoading = false;
		}
	}

	async function toggleProfile() {
		if (show) {
			closeProfile();
			return;
		}

		show = true;
		currentUsage = null;
		void refreshUsage();
		await tick();
		accountLink?.focus();
	}

	function closeProfile() {
		show = false;
		usageRequestId++;
		usageLoading = false;
		trigger?.focus();
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && show) {
			closeProfile();
		}
	}

	function logout() {
		show = false;
		auth.logout();
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if auth.user}
	<button
		bind:this={trigger}
		class="profile-trigger"
		onclick={toggleProfile}
		title={auth.user.userProfileName}
		aria-label="Account options for {auth.user.username}"
		aria-haspopup="dialog"
		aria-expanded={show}
		aria-controls="account-profile-dialog"
	>
		<span class="profile-icon" aria-hidden="true">👤</span>
		<span class="profile-username">{auth.user.username}</span>
		<span class="profile-chevron" aria-hidden="true">▾</span>
	</button>

	{#if show}
		<div class="profile-overlay">
			<button
				class="profile-backdrop"
				onclick={closeProfile}
				aria-label="Close account menu"
				tabindex="-1"
			></button>

			<dialog
				id="account-profile-dialog"
				class="profile-popover"
				open
				aria-modal="true"
				aria-labelledby="account-profile-title"
			>
				<div class="profile-header">
					<h2 id="account-profile-title">Your SyncUp account</h2>
					<button class="close-button" onclick={closeProfile} aria-label="Close account menu">
						&times;
					</button>
				</div>

				<div class="profile-body">
					<div class="user-info">
						<span class="display-name">{auth.user.userProfileName}</span>
						<span class="username">Signed in as @{auth.user.username}</span>
						<ul class="role-list" aria-label="Your roles">
							{#each roles as role (role)}
								<li class="role-pill">{role}</li>
							{/each}
						</ul>
					</div>

					<div class="profile-actions">
						<a
							bind:this={accountLink}
							class="account-link"
							href="/realms/bandguy/account/"
							target="_blank"
							rel="noopener noreferrer"
							onclick={() => (show = false)}
						>
							Manage User
						</a>
						<section class="usage-section" aria-live="polite">
							<h3>Current usage</h3>
							{#if usageLoading}
								<p>Loading usage...</p>
							{:else if usageError}
								<p class="usage-error">{usageError}</p>
							{:else if currentUsage}
								<dl>
									<div><dt>Songs</dt><dd>{currentUsage.songs}</dd></div>
									<div><dt>Sets</dt><dd>{currentUsage.sets}</dd></div>
									<div><dt>Bands</dt><dd>{currentUsage.bands}</dd></div>
									<div><dt>Data used</dt><dd>{currentUsage.totalDataMegabytes} MB</dd></div>
								</dl>
							{/if}
						</section>
						<button class="logout-button" onclick={logout}>Log out</button>
					</div>
				</div>
			</dialog>
		</div>
	{/if}
{/if}

<style>
	.profile-trigger {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 0.75rem;
		border: 1px solid rgba(148, 163, 184, 0.2);
		border-radius: 0.5rem;
		padding: 0.55rem 0.65rem;
		color: #f8fafc;
		background: rgba(255, 255, 255, 0.05);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: background-color 0.16s ease, border-color 0.16s ease;
	}

	.profile-trigger:hover,
	.profile-trigger:focus-visible {
		border-color: rgba(96, 165, 250, 0.55);
		background: rgba(96, 165, 250, 0.12);
		outline: none;
	}

	.profile-icon {
		width: 2rem;
		height: 2rem;
		display: grid;
		flex: 0 0 2rem;
		place-items: center;
		border-radius: 50%;
		color: #bfdbfe;
		background: rgba(96, 165, 250, 0.16);
		font-size: 1rem;
	}

	.profile-username {
		min-width: 0;
		flex: 1;
		overflow: hidden;
		font-size: 0.9rem;
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.profile-chevron {
		color: #94a3b8;
		font-size: 0.9rem;
	}

	.profile-overlay {
		position: fixed;
		z-index: 1100;
		inset: 0;
		display: grid;
		place-items: center;
		padding: 1rem;
	}

	.profile-backdrop {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 0;
		background: rgba(2, 6, 23, 0.72);
		backdrop-filter: blur(2px);
		cursor: default;
	}

	.profile-popover {
		position: relative;
		width: min(24rem, 100%);
		margin: 0;
		padding: 0;
		overflow: hidden;
		border: 1px solid rgba(148, 163, 184, 0.24);
		border-top: 3px solid #60a5fa;
		border-radius: 0.75rem;
		color: #f8fafc;
		background: #0f172a;
		box-shadow: 0 1.5rem 4rem rgba(0, 0, 0, 0.48);
	}

	.profile-popover:focus {
		outline: none;
	}

	.profile-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		border-bottom: 1px solid rgba(148, 163, 184, 0.16);
		padding: 1rem 1.25rem;
		background: rgba(30, 41, 59, 0.72);
	}

	.profile-header h2 {
		margin: 0;
		font-size: 1rem;
		font-weight: 700;
	}

	.close-button {
		width: 2rem;
		height: 2rem;
		border: 0;
		border-radius: 0.375rem;
		color: #cbd5e1;
		background: transparent;
		font-size: 1.5rem;
		line-height: 1;
		cursor: pointer;
	}

	.close-button:hover,
	.close-button:focus-visible {
		color: #fff;
		background: rgba(255, 255, 255, 0.1);
		outline: 2px solid #60a5fa;
		outline-offset: 2px;
	}

	.profile-body {
		padding: 1.25rem;
	}

	.user-info {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}

	.display-name {
		color: #f8fafc;
		font-size: 1.05rem;
		font-weight: 600;
	}

	.username {
		color: #94a3b8;
		font-size: 0.875rem;
	}

	.role-list {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin: 0.35rem 0 0;
		padding: 0;
		list-style: none;
	}

	.role-pill {
		border: 1px solid rgba(96, 165, 250, 0.35);
		border-radius: 999px;
		padding: 0.15rem 0.6rem;
		color: #bfdbfe;
		background: rgba(96, 165, 250, 0.12);
		font-size: 0.75rem;
		font-weight: 600;
	}

	.profile-actions {
		display: grid;
		gap: 0.6rem;
		margin-top: 1.25rem;
	}

	.account-link {
		display: flex;
		align-items: center;
		justify-content: center;
		border: 1px solid #3b82f6;
		border-radius: 0.45rem;
		padding: 0.65rem 1rem;
		color: #fff;
		background: #2563eb;
		font-size: 0.9rem;
		font-weight: 600;
		text-decoration: none;
		transition: background-color 0.16s ease;
	}

	.account-link:hover,
	.account-link:focus-visible {
		background: #1d4ed8;
		outline: 2px solid #93c5fd;
		outline-offset: 2px;
	}

	.usage-section {
		border: 1px solid rgba(148, 163, 184, 0.18);
		border-radius: 0.45rem;
		padding: 0.75rem 1rem;
		color: #cbd5e1;
		background: rgba(30, 41, 59, 0.45);
		font-size: 0.85rem;
	}

	.usage-section h3 {
		margin: 0 0 0.6rem;
		color: #f8fafc;
		font-size: 0.9rem;
	}

	.usage-section p {
		margin: 0;
	}

	.usage-section dl {
		display: grid;
		gap: 0.35rem;
		margin: 0;
	}

	.usage-section dl div {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
	}

	.usage-section dd {
		margin: 0;
		color: #f8fafc;
		font-variant-numeric: tabular-nums;
	}

	.usage-error {
		color: #fca5a5;
	}

	.logout-button {
		border: 1px solid rgba(148, 163, 184, 0.18);
		border-radius: 0.45rem;
		padding: 0.6rem 1rem;
		color: #94a3b8;
		background: transparent;
		font: inherit;
		font-size: 0.85rem;
		cursor: pointer;
		transition: color 0.16s ease, background-color 0.16s ease;
	}

	.logout-button:hover,
	.logout-button:focus-visible {
		color: #e2e8f0;
		background: rgba(148, 163, 184, 0.1);
		outline: 2px solid #64748b;
		outline-offset: 2px;
	}

	@media (prefers-reduced-motion: reduce) {
		.profile-trigger,
		.account-link,
		.logout-button {
			transition: none;
		}
	}
</style>
