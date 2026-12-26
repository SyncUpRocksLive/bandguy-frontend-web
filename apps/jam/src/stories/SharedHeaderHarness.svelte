<script lang="ts">
	import { onMount } from 'svelte';
	import { auth } from '@shared/ui/stores/Auth.svelte';
	import { resetServerInfoCache } from '@shared/ui/serverInfo';
	import type { HeaderNavigationItem } from '@shared/ui/components/HeaderNavigation';
	import SharedAppHeader from '@shared/ui/components/SharedAppHeader.svelte';
	import AppVersionInfo from '@shared/ui/components/AppVersionInfo.svelte';

	interface Props {
		signedIn: boolean;
	}

	let { signedIn }: Props = $props();

	const navigation: HeaderNavigationItem[] = [
		{ label: 'MIXING ROOM', href: '/mixingroom' },
		{ label: 'JAM', href: '/jam' }
	];

	const originalFetch = globalThis.fetch;

	onMount(() => {
		const previousUser = auth.user;
		resetServerInfoCache();
		auth.user = signedIn
			? {
					isLoggedIn: true,
					userId: 'story-user',
					userProfileName: 'Story User',
					username: 'story'
				}
			: null;

		globalThis.fetch = (async (input: RequestInfo | URL) =>
			String(input).includes('/api/server_info')
				? new Response(JSON.stringify({ apiVersion: 'v1.2.3', features: {} }), {
						status: 200,
						headers: { 'Content-Type': 'application/json' }
					})
				: new Response(null, { status: 404 })) as typeof fetch;

		return () => {
			globalThis.fetch = originalFetch;
			auth.user = previousUser;
			resetServerInfoCache();
		};
	});
</script>

<SharedAppHeader {navigation}>
	{#snippet footer()}
		<AppVersionInfo />
	{/snippet}
</SharedAppHeader>
