<script lang="ts">
	import { tick } from 'svelte';
	import { auth } from '@shared/ui/stores/Auth.svelte';
	import { getPlan } from '@shared/services/syncuprocks/musician/Api';
	import { friendlyRoles } from '@shared/services/syncuprocks/auth/Roles';
	import {
		formatMegabytesWithLimit,
		formatWithLimit,
		storageUsagePercent,
		usagePercent,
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

	const NEAR_LIMIT_PERCENT = 80;
	const MEBIBYTE = 1024 * 1024;

	let tiers = $derived(currentPlan?.tiers ?? []);
	let songsPercent = $derived(
		currentPlan ? usagePercent(currentPlan.usage.songs, currentPlan.limits.songs) : 0
	);
	let setsPercent = $derived(
		currentPlan ? usagePercent(currentPlan.usage.sets, currentPlan.limits.setlists) : 0
	);
	let nearLimit = $derived(
		Math.max(songsPercent, setsPercent, storagePercent) >= NEAR_LIMIT_PERCENT
	);
	let topTierLimits = $derived(tiers.length > 0 ? tiers[tiers.length - 1].limits : null);
	let exceedsTopTier = $derived(
		currentPlan !== null &&
		topTierLimits !== null &&
		(currentPlan.usage.songs > topTierLimits.songs ||
			currentPlan.usage.sets > topTierLimits.setlists ||
			currentPlan.usage.totalDataBytes > topTierLimits.storageMegabytes * MEBIBYTE)
	);
	let tierIndex = $derived(
		tiers.findIndex((t) => t.name.toLowerCase() === (currentPlan?.tierName ?? '').toLowerCase())
	);
	let currentTier = $derived(tierIndex >= 0 ? tiers[tierIndex] : null);
	let nextTier = $derived(tierIndex >= 0 ? (tiers[tierIndex + 1] ?? null) : null);

	let compareRows = $derived(
		((): { label: string; current: string; next: string }[] => {
			const cur = currentTier?.limits ?? currentPlan?.limits ?? null;
			const next = nextTier?.limits ?? null;
			const price = (tier: { priceMonthlyUsd: number } | null) =>
				tier === null ? '—' : tier.priceMonthlyUsd === 0 ? 'Free' : `$${tier.priceMonthlyUsd}/mo`;
			const num = (value: number | null, suffix = '') =>
				value === null ? '—' : `${value}${suffix}`;
			const storage = (megabytes: number | null) =>
				megabytes === null ? '—' : megabytes >= 1024 ? `${megabytes / 1024} GB` : `${megabytes} MB`;
			const usage = currentPlan?.usage ?? null;
			return [
				{ label: 'Price', current: price(currentTier), next: price(nextTier) },
				{
					label: 'Songs',
					current: usage && cur ? `${usage.songs} / ${cur.songs}` : '—',
					next: num(next?.songs ?? null)
				},
				{
					label: 'Sets',
					current: usage && cur ? `${usage.sets} / ${cur.setlists}` : '—',
					next: num(next?.setlists ?? null)
				},
				{
					label: 'Storage',
					current:
						usage && cur?.storageMegabytes
							? formatMegabytesWithLimit(usage.totalDataBytes, cur.storageMegabytes)
							: storage(cur?.storageMegabytes ?? null),
					next: storage(next?.storageMegabytes ?? null)
				},
				{
					label: 'Bands',
					current: usage && cur ? `${usage.bands} / ${cur.bands}` : '—',
					next: num(next?.bands ?? null)
				}
			];
		})()
	);

	let upgradeChain = $derived(
		((): string | null => {
			const index = tiers.findIndex(
				(t) => t.name.toLowerCase() === (currentPlan?.tierName ?? '').toLowerCase()
			);
			if (index < 0 || index === tiers.length - 1) return null;
			return tiers.slice(index).map((t) => t.name).join(' → ');
		})()
	);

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
								Current subscription
								{#if currentPlan}
								<span class="subscription-state">
									Active
									(<a
										class="plan-badge"
										href="/upgrade.html"
										target="_blank"
										rel="noopener"
										title="Compare tiers and upgrade"
									>
										{currentPlan.tierName}
									</a>
									)
								</span>
								{/if}
							</h3>
							{#if currentPlan}
							<p class="renews-line">Renews: Never</p>
							{/if}
							{#if usageLoading}
								<p>Loading usage...</p>
							{:else if usageError}
								<p class="usage-error">{usageError}</p>
							{:else if currentPlan}
								{#if tiers.length > 0}
									<table class="compare-table">
										<thead>
											<tr>
												<th scope="col">Tiers</th>
												<th scope="col">Current</th>
												<th scope="col" class="next-col">
													{nextTier?.name ?? 'Custom'}
													{#if nextTier}
														<a href="/upgrade.html" target="_blank" rel="noopener">
															Upgrade
														</a>
													{/if}
												</th>
											</tr>
										</thead>
										<tbody>
											{#each compareRows as row (row.label)}
												<tr>
													<th scope="row">{row.label}</th>
													<td>{row.current}</td>
													<td class="next-col">{row.next}</td>
												</tr>
											{/each}
											{#if hasStorageLimit}
												<tr class="meter-row">
													<td colspan="3">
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
													</td>
												</tr>
											{/if}
										</tbody>
									</table>
								{:else}
									<dl>
										<div><dt>Songs</dt><dd>{formatWithLimit(currentPlan.usage.songs, currentPlan.limits.songs)}</dd></div>
										<div><dt>Sets</dt><dd>{formatWithLimit(currentPlan.usage.sets, currentPlan.limits.setlists)}</dd></div>
										<div><dt>Bands</dt><dd>{formatWithLimit(currentPlan.usage.bands, currentPlan.limits.bands)}</dd></div>
										<div><dt>Storage</dt><dd>{storageLabel}</dd></div>
									</dl>
								{/if}
								{#if nextTier}
									<p class="plans-note">
										{nextTier.name} provides more room.
										<a href="/upgrade.html" target="_blank" rel="noopener">
											Compare &amp; upgrade
										</a>
									</p>
								{:else}
									<p class="plans-note">
										Custom pricing options exist if needed.
										<a href="/upgrade.html#custom-pricing" target="_blank" rel="noopener">
											Contact our sales team
										</a>
									</p>
								{/if}
							{/if}
						</section>

						{#if currentPlan && !usageLoading && !usageError && tiers.length > 0}
							{#if exceedsTopTier}
								<div class="quota-banner danger" role="status">
									Your usage is beyond the largest published tier. Custom pricing options
									exist if needed.
									<a href="/upgrade.html#custom-pricing" target="_blank" rel="noopener">
										Contact our sales team
									</a>
								</div>
							{:else if nearLimit}
								<div class="quota-banner warning" role="status">
									You're close to your {currentPlan.tierName} limits.
									{#if upgradeChain}
										<a href="/upgrade.html" target="_blank" rel="noopener">
											Compare {upgradeChain}
										</a>
									{:else}
										<a href="/upgrade.html" target="_blank" rel="noopener">
											See upgrade options
										</a>
									{/if}
								</div>
							{/if}
						{/if}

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
		width: min(30rem, 100%);
		max-height: 85vh;
		display: flex;
		flex-direction: column;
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
		overflow-y: auto;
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
		text-decoration: none;
		cursor: pointer;
	}

	.plan-badge:hover,
	.plan-badge:focus-visible {
		color: var(--sg-accent-contrast);
		background: var(--sg-accent);
		outline: none;
	}

	.quota-banner {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		border-radius: 0.45rem;
		padding: 0.6rem 0.8rem;
		font-size: 0.85rem;
	}

	.quota-banner a {
		font-weight: 700;
	}

	.quota-banner.warning {
		border: 1px solid var(--sg-warning);
		color: var(--sg-text-strong);
		background: var(--sg-surface);
	}

	.quota-banner.danger {
		border: 1px solid var(--sg-danger);
		color: var(--sg-text-strong);
		background: var(--sg-surface);
	}

	.meter-row td {
		padding: 0.35rem 0.4rem 0;
	}

	.subscription-state {
		font-weight: 500;
	}

	.renews-line {
		margin: 0 0 0.5rem;
		font-size: 0.85rem;
		color: var(--sg-text-muted, #9ca3af);
	}

	.compare-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.8rem;
	}

	.compare-table th,
	.compare-table td {
		padding: 0.22rem 0.4rem;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	.compare-table th[scope='row'],
	.compare-table thead th:first-child {
		text-align: left;
	}

	.compare-table thead th {
		color: var(--sg-text-strong);
		font-size: 0.82rem;
	}

	.compare-table tbody th {
		color: var(--sg-text-muted);
		font-weight: 400;
	}

	.compare-table td {
		color: var(--sg-text-strong);
	}

	.compare-table .next-col {
		color: var(--sg-accent);
	}

	.plan-current-pill {
		margin-left: 0.4rem;
		border-radius: 999px;
		padding: 0.05rem 0.45rem;
		color: var(--sg-accent-contrast);
		background: var(--sg-accent);
		font-size: 0.62rem;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.plans-note {
		margin: 0.45rem 0 0;
		color: var(--sg-text-muted);
		font-size: 0.72rem;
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
		border: 1px solid var(--sg-danger);
		border-radius: 0.45rem;
		padding: 0.6rem 1rem;
		color: var(--sg-danger);
		background: color-mix(in srgb, var(--sg-danger) 12%, transparent);
		font: inherit;
		font-size: 0.85rem;
		font-weight: 600;
		cursor: pointer;
		transition: color 0.16s ease, background-color 0.16s ease;
	}

	.logout-button:hover,
	.logout-button:focus-visible {
		color: #fff;
		background: var(--sg-danger-hover);
		outline: 2px solid var(--sg-danger);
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
