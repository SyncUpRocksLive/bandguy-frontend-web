<script lang="ts">
	import type { Snippet } from 'svelte';
	import { auth } from '@shared/ui/stores/Auth.svelte';

	interface Props {
		authenticated: Snippet;
		anonymous: Snippet;
	}

	let { authenticated, anonymous }: Props = $props();
</script>

{#if auth.isAuthenticated === null}
	<div class="auth-gate-pending" role="status">
		<span class="spinner" aria-hidden="true"></span>
		<span class="visually-hidden">Checking your session…</span>
	</div>
{:else if auth.isAuthenticated}
	{@render authenticated()}
{:else}
	{@render anonymous()}
{/if}

<style>
	.auth-gate-pending {
		display: grid;
		place-items: center;
		min-height: 60vh;
		padding: 2rem;
	}

	.spinner {
		width: 2rem;
		height: 2rem;
		border: 3px solid var(--sg-border-subtle);
		border-top-color: var(--sg-accent);
		border-radius: 50%;
		animation: auth-gate-spin 0.75s linear infinite;
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	@keyframes auth-gate-spin {
		to {
			transform: rotate(360deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.spinner {
			animation: none;
		}
	}
</style>
