<script lang="ts">
	import { tick } from 'svelte';
	import { auth } from '@shared/ui/stores/Auth.svelte';
	import { getPlan } from '@shared/services/syncuprocks/musician/Api';
	import { friendlyRoles } from '@shared/services/syncuprocks/auth/Roles';
	import {
		formatMegabytesWithLimit,
		formatWithLimit,
		storageUsagePercent,
		usageTone
	} from '@shared/ui/usageLimits';
	import type { MusicianPlan } from '@shared/services/syncuprocks/musician/Types';

	let roles = $derived(friendlyRoles(auth.roles));
	let show = $state(false);
	let trigger = $state<HTMLButtonElement | null>(null);
	let accountLink = $state<HTMLAnchorElement | null>(null);
	let currentPlan = $state<MusicianPlan | null>(null);
	let usageLoading = $state(false);
	let usageError = $state('');
	let usageRequestId = 0;
	let storagePercent = $derived(
		currentPlan
			? storageUsagePercent(currentPlan.usage.totalDataBytes, currentPlan.limits.storageMegabytes)
			: 0
	);
	let storageTone = $derived(usageTone(storagePercent));
	let storageLabel = $derived(
		currentPlan
			? formatMegabytesWithLimit(
					currentPlan.usage.totalDataBytes,
					currentPlan.limits.storageMegabytes
				)
			: ''
	);
	let hasStorageLimit = $derived((currentPlan?.limits.storageMegabytes ?? 0) > 0);

	async function refreshUsage() {
		const requestId = ++usageRequestId;
		usageLoading = true;
		usageError = '';

		try {
			const plan = await getPlan();
			if (requestId !== usageRequestId) return;

			if (plan.ok) {
				currentPlan = plan.value;
			} else {
				currentPlan = null;
				usageError = plan.error.message;
			}
		} catch (error) {
			if (requestId !== usageRequestId) return;
			currentPlan = null;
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
		currentPlan = null;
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
							<h3>
								Current usage
								{#if currentPlan}<span class="plan-badge">{currentPlan.tierName}</span>{/if}
							</h3>
							{#if usageLoading}
								<p>Loading usage...</p>
							{:else if usageError}
								<p class="usage-error">{usageError}</p>
							{:else if currentPlan}
								<dl>
									<div><dt>Songs</dt><dd>{formatWithLimit(currentPlan.usage.songs, currentPlan.limits.songs)}</dd></div>
									<div><dt>Sets</dt><dd>{formatWithLimit(currentPlan.usage.sets, currentPlan.limits.setlists)}</dd></div>
									<div><dt>Bands</dt><dd>{formatWithLimit(currentPlan.usage.bands, currentPlan.limits.bands)}</dd></div>
								</dl>
								<div class="storage-usage">
									<div class="storage-usage-head">
										<span class="storage-label">Storage</span>
										<span class="storage-value">
											{storageLabel}
											{#if hasStorageLimit}
												<span class="storage-percent">{Math.round(storagePercent)}%</span>
											{/if}
										</span>
									</div>
									{#if hasStorageLimit}
										<div
											class="storage-meter"
											role="meter"
											aria-label="Storage usage"
											aria-valuemin="0"
											aria-valuemax="100"
											aria-valuenow={Math.round(storagePercent)}
											aria-valuetext={`${storageLabel} (${Math.round(storagePercent)}%)`}
										>
											<span
												class="storage-meter-fill {storageTone}"
												style={`width: ${storagePercent}%`}
											></span>
										</div>
									{/if}
								</div>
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
		border: 1px solid var(--sg-border-subtle);
		border-radius: 0.5rem;
		padding: 0.55rem 0.65rem;
		color: var(--sg-text-strong);
		background: var(--sg-surface);
		font: inherit;
		text-align: left;
		cursor: pointer;
		transition: background-color 0.16s ease, border-color 0.16s ease;
	}

	.profile-trigger:hover,
	.profile-trigger:focus-visible {
		border-color: var(--sg-border-strong);
		background: var(--sg-surface-hover);
		outline: none;
	}

	.profile-icon {
		width: 2rem;
		height: 2rem;
		display: grid;
		flex: 0 0 2rem;
		place-items: center;
		border-radius: 50%;
		color: var(--sg-accent-contrast);
		background: var(--sg-accent);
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
		color: var(--sg-text-muted);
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
		background: var(--sg-surface-sunken);
		backdrop-filter: blur(2px);
		cursor: default;
	}

	.profile-popover {
		position: relative;
		width: min(24rem, 100%);
		margin: 0;
		padding: 0;
		overflow: hidden;
		border: 1px solid var(--sg-border);
		border-top: 3px solid var(--sg-accent);
		border-radius: 0.75rem;
		color: var(--sg-text-strong);
		background: var(--sg-surface-solid);
		box-shadow: 0 1.5rem 4rem var(--sg-shadow);
	}

	.profile-popover:focus {
		outline: none;
	}

	.profile-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		border-bottom: 1px solid var(--sg-border-subtle);
		padding: 1rem 1.25rem;
		background: var(--sg-surface-raised);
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
		color: var(--sg-text);
		background: transparent;
		font-size: 1.5rem;
		line-height: 1;
		cursor: pointer;
	}

	.close-button:hover,
	.close-button:focus-visible {
		color: var(--sg-text-strong);
		background: var(--sg-border-subtle);
		outline: 2px solid var(--sg-accent);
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
		color: var(--sg-text-strong);
		font-size: 1.05rem;
		font-weight: 600;
	}

	.username {
		color: var(--sg-text-muted);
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
		border: 1px solid var(--sg-border-strong);
		border-radius: 999px;
		padding: 0.15rem 0.6rem;
		color: var(--sg-accent-contrast);
		background: var(--sg-accent);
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
		border: 1px solid var(--sg-accent);
		border-radius: 0.45rem;
		padding: 0.65rem 1rem;
		color: var(--sg-accent-contrast);
		background: var(--sg-accent);
		font-size: 0.9rem;
		font-weight: 600;
		text-decoration: none;
		transition: background-color 0.16s ease;
	}

	.account-link:hover,
	.account-link:focus-visible {
		background: var(--sg-accent-hover);
		outline: 2px solid var(--sg-border-strong);
		outline-offset: 2px;
	}

	.usage-section {
		border: 1px solid var(--sg-border-subtle);
		border-radius: 0.45rem;
		padding: 0.75rem 1rem;
		color: var(--sg-text);
		background: var(--sg-surface);
		font-size: 0.85rem;
	}

	.usage-section h3 {
		margin: 0 0 0.6rem;
		color: var(--sg-text-strong);
		font-size: 0.9rem;
	}

	.plan-badge {
		margin-left: 0.4rem;
		border: 1px solid var(--sg-border-strong);
		border-radius: 999px;
		padding: 0.05rem 0.5rem;
		color: var(--sg-text-muted);
		font-size: 0.68rem;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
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
		color: var(--sg-text-strong);
		font-variant-numeric: tabular-nums;
	}

	.storage-usage {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		margin-top: 0.35rem;
	}

	.storage-usage-head {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
	}

	.storage-value {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		color: var(--sg-text-strong);
		font-variant-numeric: tabular-nums;
	}

	.storage-percent {
		color: var(--sg-text-muted);
		font-size: 0.78rem;
		font-weight: 600;
	}

	.storage-meter {
		width: 100%;
		height: 0.5rem;
		overflow: hidden;
		border-radius: 999px;
		background: var(--sg-border-subtle);
	}

	.storage-meter-fill {
		display: block;
		height: 100%;
		border-radius: inherit;
		transition: width 0.2s ease;
	}

	.storage-meter-fill.ok {
		background: var(--sg-success);
	}

	.storage-meter-fill.warning {
		background: var(--sg-warning);
	}

	.storage-meter-fill.danger {
		background: var(--sg-danger);
	}

	.usage-error {
		color: var(--sg-danger);
	}

	.logout-button {
		border: 1px solid var(--sg-border-subtle);
		border-radius: 0.45rem;
		padding: 0.6rem 1rem;
		color: var(--sg-text-muted);
		background: transparent;
		font: inherit;
		font-size: 0.85rem;
		cursor: pointer;
		transition: color 0.16s ease, background-color 0.16s ease;
	}

	.logout-button:hover,
	.logout-button:focus-visible {
		color: var(--sg-text-strong);
		background: var(--sg-border-subtle);
		outline: 2px solid var(--sg-border-strong);
		outline-offset: 2px;
	}

	@media (prefers-reduced-motion: reduce) {
		.profile-trigger,
		.account-link,
		.logout-button,
		.storage-meter-fill {
			transition: none;
		}
	}
</style>
