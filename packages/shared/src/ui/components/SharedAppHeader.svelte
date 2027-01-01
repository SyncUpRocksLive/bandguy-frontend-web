<script lang="ts">
	import { fly, fade } from 'svelte/transition';
	import type { Snippet } from 'svelte';
	import type { HeaderNavigationItem } from './HeaderNavigation';

	interface Props {
		navigation: HeaderNavigationItem[];
		center?: Snippet;
		actions?: Snippet;
		profile?: Snippet;
		footer?: Snippet;
	}

	let { navigation, center, actions, profile, footer }: Props = $props();
	let isMenuOpen = $state(false);

	function closeMenu() {
		isMenuOpen = false;
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			closeMenu();
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="shared-header">
	<header class="header-bar">
		<button
			class="menu-toggle"
			class:open={isMenuOpen}
			onclick={() => (isMenuOpen = !isMenuOpen)}
			aria-label={isMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
			aria-expanded={isMenuOpen}
			aria-controls="shared-app-navigation"
		>
			<span></span>
			<span></span>
			<span></span>
		</button>

		<div class="header-center">
			{@render center?.()}
		</div>

		<div class="header-actions">
			{@render actions?.()}
		</div>
	</header>

	{#if isMenuOpen}
		<button
			class="menu-backdrop"
			aria-label="Close navigation menu"
			onclick={closeMenu}
			transition:fade={{ duration: 150 }}
		></button>

		<nav
			id="shared-app-navigation"
			class="side-menu"
			aria-label="Main navigation"
			transition:fly={{ x: -18, duration: 180 }}
		>
			<div class="menu-heading">
				<span>MENU</span>
				<button
					class="menu-close"
					onclick={closeMenu}
					aria-label="Close navigation drawer"
				>&times;</button>
			</div>

			{#if profile}
				<div class="menu-profile">
					{@render profile()}
				</div>
			{/if}

			<div class="menu-links">
				{#each navigation as item (item.label)}
					<a
						href={item.href}
						onclick={(event) => {
							item.onclick?.(event);
							closeMenu();
						}}
					>{item.label}</a>
					{#each item.children ?? [] as child (child.label)}
						<a
							class="menu-child-link"
							href={child.href}
							onclick={(event) => {
								child.onclick?.(event);
								closeMenu();
							}}
						>{child.label}</a>
					{/each}
				{/each}
			</div>

			{#if footer}
				<div class="menu-footer">
					{@render footer()}
				</div>
			{/if}
		</nav>
	{/if}
</div>

<style>
	.shared-header {
		position: relative;
		z-index: 1000;
	}

	.header-bar {
		min-height: 44px;
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 2px 8px;
		border-bottom: 1px solid var(--sg-border-subtle);
		background: var(--sg-header-bg);
		color: var(--sg-text-strong);
	}

	.menu-toggle {
		width: 36px;
		height: 36px;
		display: flex;
		flex: 0 0 36px;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 4px;
		border: 0;
		border-radius: 4px;
		padding: 5px;
		background: transparent;
		cursor: pointer;
	}

	.menu-toggle:hover,
	.menu-toggle:focus-visible {
		background: var(--sg-border-subtle);
	}

	.menu-toggle span {
		width: 20px;
		height: 2px;
		background: var(--sg-text-strong);
		transition: transform 0.2s ease, opacity 0.2s ease;
	}

	.menu-toggle.open span:nth-child(1) {
		transform: translateY(6px) rotate(45deg);
	}

	.menu-toggle.open span:nth-child(2) {
		opacity: 0;
	}

	.menu-toggle.open span:nth-child(3) {
		transform: translateY(-6px) rotate(-45deg);
	}

	.header-center {
		min-width: 0;
		flex: 1 1 auto;
		overflow: hidden;
	}

	.header-center:empty {
		display: none;
	}

	.header-actions {
		min-width: 0;
		display: flex;
		flex: 0 1 auto;
		align-items: center;
		justify-content: flex-end;
		gap: 8px;
		margin-left: auto;
	}

	.header-actions :global(.config-button),
	.header-actions :global(.status-button),
	.header-actions :global(.profile-button) {
		padding: 0.375rem;
		line-height: 1;
	}

	.menu-backdrop {
		position: fixed;
		z-index: 1001;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 0;
		background: var(--sg-surface-sunken);
		cursor: default;
	}

	.side-menu {
		position: fixed;
		z-index: 1002;
		inset: 0 auto 0 0;
		width: min(20rem, 86vw);
		display: flex;
		flex-direction: column;
		overflow: hidden;
		border-right: 1px solid var(--sg-border-subtle);
		background: var(--sg-menu-bg);
		box-shadow: 12px 0 32px var(--sg-shadow);
	}

	.menu-heading {
		min-height: 48px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		border-bottom: 1px solid var(--sg-border-subtle);
		padding: 6px 16px;
		color: var(--sg-text-muted);
		font-size: 0.8rem;
		font-weight: 700;
		letter-spacing: 0.12em;
	}

	.menu-close {
		width: 36px;
		height: 36px;
		border: 0;
		border-radius: 4px;
		color: var(--sg-text-strong);
		background: transparent;
		font-size: 1.6rem;
		cursor: pointer;
	}

	.menu-close:hover,
	.menu-close:focus-visible {
		background: var(--sg-border-subtle);
	}

	.menu-links {
		flex: 1 1 auto;
		overflow-y: auto;
	}

	.menu-footer {
		flex-shrink: 0;
		background: var(--sg-menu-bg);
	}

	.menu-profile {
		min-height: 58px;
		display: flex;
		align-items: center;
		border-bottom: 1px solid var(--sg-border-subtle);
		padding: 8px 16px;
		color: var(--sg-text-strong);
	}

	.side-menu a {
		display: block;
		border-bottom: 1px solid var(--sg-border-subtle);
		padding: 15px 20px;
		color: var(--sg-text);
		text-decoration: none;
	}

	.side-menu a:hover,
	.side-menu a:focus-visible {
		background: var(--sg-surface-hover);
		color: var(--sg-text-strong);
	}

	.side-menu a.menu-child-link {
		padding-left: 40px;
		font-size: 0.85rem;
		letter-spacing: 0.04em;
		color: var(--sg-text-muted);
	}

	@media (max-width: 480px) {
		.header-bar {
			flex-wrap: wrap;
			gap: 6px;
			padding-inline: 6px;
		}

		.header-center {
			order: 3;
			flex: 1 0 100%;
		}

		.header-actions {
			max-width: calc(100% - 48px);
			gap: 4px;
			flex-wrap: wrap;
		}

		.header-actions :global(.connection-status) {
			white-space: normal;
		}
	}
</style>
