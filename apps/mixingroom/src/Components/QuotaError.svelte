<script lang="ts">
	let { error }: { error?: string | null } = $props();

	const isQuota = $derived(/tier allows up to|quota_exceeded/i.test(error ?? ''));
</script>

{#if error}
	<p class="error-text">
		Error: {error}
		{#if isQuota}
			<a class="upgrade-link" href="/upgrade.html" target="_blank" rel="noopener">click here to upgrade</a>
		{/if}
	</p>
{/if}

<style>
	.error-text {
		margin: 0;
	}

	.upgrade-link {
		color: #fbbf24;
		text-decoration: underline;
		margin-left: 0.4rem;
	}
</style>