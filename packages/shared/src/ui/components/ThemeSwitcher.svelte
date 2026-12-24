<script lang="ts">
	import { THEME_OPTIONS, type ThemeStore } from '@shared/ui/stores/Theme.svelte';

	interface Props {
		store: ThemeStore;
	}

	const { store }: Props = $props();

	let open = $state(false);

	function choose(theme: (typeof THEME_OPTIONS)[number]['id']) {
		store.set(theme);
		open = false;
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape') open = false;
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="theme-switcher">
	<button
		type="button"
		class="theme-trigger"
		aria-label="Choose colour theme"
		aria-haspopup="listbox"
		aria-expanded={open}
		title="Theme"
		onclick={() => (open = !open)}
	>
		<span class="swatch" data-theme-swatch={store.current}></span>
		<span class="theme-name">{THEME_OPTIONS.find((t) => t.id === store.current)?.label}</span>
	</button>

	{#if open}
		<button
			type="button"
			class="theme-backdrop"
			aria-label="Close theme menu"
			onclick={() => (open = false)}
		></button>

		<ul class="theme-menu" role="listbox" aria-label="Colour themes">
			{#each THEME_OPTIONS as option (option.id)}
				<li>
					<button
						type="button"
						role="option"
						aria-selected={option.id === store.current}
						class:active={option.id === store.current}
						onclick={() => choose(option.id)}
					>
						<span class="swatch" data-theme-swatch={option.id}></span>
						<span class="option-copy">
							<span class="option-label">{option.label}</span>
							<span class="option-description">{option.description}</span>
						</span>
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.theme-switcher {
		position: relative;
	}

	.theme-trigger {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		max-width: 12rem;
		padding: 0.375rem 0.5rem;
		border: 1px solid var(--sg-border-subtle);
		border-radius: 4px;
		background: transparent;
		color: var(--sg-text);
		font: inherit;
		font-size: 0.8rem;
		cursor: pointer;
	}

	.theme-trigger:hover,
	.theme-trigger:focus-visible {
		background: var(--sg-border-subtle);
		outline: none;
	}

	.theme-name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.swatch {
		width: 12px;
		height: 12px;
		flex: 0 0 auto;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.35);
	}

	.swatch[data-theme-swatch='rock-light'] {
		background: linear-gradient(135deg, #213547 50%, #ffffff 50%);
	}

	.swatch[data-theme-swatch='rock-dark'] {
		background: linear-gradient(135deg, #213547 50%, #3ea6ff 50%);
	}

	.swatch[data-theme-swatch='rock-on'] {
		background: linear-gradient(135deg, #ff2d95 50%, #ffb020 50%);
	}

	.theme-backdrop {
		position: fixed;
		z-index: 1098;
		inset: 0;
		width: 100%;
		height: 100%;
		border: 0;
		background: transparent;
		cursor: default;
	}

	.theme-menu {
		position: absolute;
		z-index: 1099;
		top: calc(100% + 6px);
		right: 0;
		width: min(16rem, calc(100vw - 1.5rem));
		margin: 0;
		padding: 4px;
		list-style: none;
		border: 1px solid var(--sg-border-subtle);
		border-radius: 6px;
		background: var(--sg-surface-solid);
		box-shadow: 0 12px 32px var(--sg-shadow);
	}

	.theme-menu button {
		display: flex;
		align-items: center;
		gap: 10px;
		width: 100%;
		padding: 8px 10px;
		border: 0;
		border-radius: 4px;
		background: transparent;
		color: var(--sg-text);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}

	.theme-menu button:hover,
	.theme-menu button:focus-visible {
		background: var(--sg-border-subtle);
		outline: none;
	}

	.theme-menu button.active {
		background: var(--sg-accent);
		color: var(--sg-accent-contrast);
	}

	.option-copy {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.option-label {
		font-size: 0.85rem;
		font-weight: 600;
	}

	.option-description {
		font-size: 0.72rem;
		opacity: 0.8;
	}

	@media (max-width: 480px) {
		.theme-name {
			display: none;
		}
	}
</style>
