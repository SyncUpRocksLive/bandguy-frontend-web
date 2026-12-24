<!--
@component
Renders queued toasts from `@shared/ui/stores/Toasts.svelte`. Mount once per app.
-->
<script lang="ts">
	import { toast } from '@shared/ui/stores/Toasts.svelte';
</script>

<div class="toast-host" aria-live="assertive" aria-atomic="false">
	{#each toast.toasts as item (item.id)}
		<div class="toast toast-{item.level}" role={item.level === 'error' ? 'alert' : 'status'}>
			<div class="toast-body">
				<p class="toast-message">{item.message}</p>
				{#if item.details}
					<p class="toast-details">{item.details}</p>
				{/if}
			</div>
			<button
				class="toast-close"
				type="button"
				aria-label="Dismiss notification"
				onclick={() => toast.dismiss(item.id)}
			>
				&times;
			</button>
		</div>
	{/each}
</div>

<style>
	.toast-host {
		position: fixed;
		bottom: 1.25rem;
		right: 1.25rem;
		z-index: 10000;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		max-width: min(26rem, calc(100vw - 2.5rem));
		pointer-events: none;
	}

	.toast {
		display: flex;
		align-items: flex-start;
		gap: 0.75rem;
		padding: 0.85rem 1rem;
		border: 1px solid var(--sg-border-subtle);
		border-left-width: 4px;
		border-radius: 8px;
		background: var(--sg-surface-solid);
		box-shadow: 0 10px 30px var(--sg-shadow);
		color: var(--sg-text-strong);
		pointer-events: auto;
	}

	.toast-error {
		border-left-color: var(--sg-danger);
	}

	.toast-warning {
		border-left-color: var(--sg-warning);
	}

	.toast-info {
		border-left-color: var(--sg-accent-2);
	}

	.toast-success {
		border-left-color: var(--sg-success);
	}

	.toast-body {
		flex: 1;
		min-width: 0;
	}

	.toast-message {
		margin: 0;
		font-size: 0.9rem;
		font-weight: 600;
		line-height: 1.3;
		overflow-wrap: anywhere;
	}

	.toast-details {
		margin: 0.35rem 0 0;
		font-size: 0.8rem;
		line-height: 1.35;
		color: var(--sg-text-muted);
		overflow-wrap: anywhere;
	}

	.toast-close {
		flex-shrink: 0;
		background: transparent;
		border: none;
		color: var(--sg-text-muted);
		font-size: 1.1rem;
		line-height: 1;
		cursor: pointer;
		padding: 0 0.15rem;
	}

	.toast-close:hover {
		color: var(--sg-text-strong);
	}
</style>
