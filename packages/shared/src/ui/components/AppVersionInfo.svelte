<script lang="ts">
	import { auth } from '@shared/ui/stores/Auth.svelte';
	import {
		cachedServerInfo,
		loadServerInfo,
		serverInfoFailed,
		webVersion,
		type ServerInfoResponse
	} from '@shared/ui/serverInfo';

	let info = $state<ServerInfoResponse | null>(cachedServerInfo());
	let failed = $state(serverInfoFailed());

	$effect(() => {
		if (!auth.user || info || failed) return;

		let cancelled = false;
		void loadServerInfo().then(() => {
			if (cancelled) return;
			info = cachedServerInfo();
			failed = serverInfoFailed();
		});

		return () => {
			cancelled = true;
		};
	});
</script>

{#if auth.user}
	<div class="version-info" aria-live="polite">
		<span>Web: {webVersion()}</span>
		<span>API: {info?.apiVersion ?? (failed ? 'API version unavailable' : 'Loading…')}</span>
	</div>
{/if}

<style>
	.version-info {
		display: flex;
		flex-wrap: wrap;
		gap: 0.15rem 0.75rem;
		border-top: 1px solid var(--sg-border-subtle);
		padding: 10px 16px;
		color: var(--sg-text-muted);
		font-size: 0.75rem;
		user-select: text;
	}
</style>
