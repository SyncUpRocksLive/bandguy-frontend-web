<script lang="ts">
	import { QueryClientProvider } from "@tanstack/svelte-query";
	import AuthGate from "@shared/ui/components/AuthGate.svelte";
	import { router } from "./Router.svelte";
	import Login from "@shared/ui/components/Login.svelte";
	import Home from "./Components/Area/Home.svelte";
	import SetList from "./Components/Area/SetList.svelte";
	import SetView from "./Components/Area/SetView.svelte";
	import TopNavBar from "./Components/NavBar/TopNavBar.svelte";
	import { peerStore } from "./Stores/PeerStore.svelte";
	import { queryClient } from "./QueryClient";
	import { PeerOperationMode } from "./Types/Types";
	import { onMount } from "svelte";
	import { get } from "svelte/store";
	import { appState } from "./State.svelte";
	import { orchestrator } from "./Support/Services/SyncUpOrchestrator";

	onMount(async () => {
		await appState.loadFromStorage();

		// Add in the implementation dependencies
		peerStore.linkOrchestrator(orchestrator);
	});

	$effect(() => {
		// Based on route params - ensure our peerStore reflects proper config
		const routeArea = router.route.area;
		if (routeArea === "HostSetView" && !get(peerStore).peerChannelDetail) {
			router.replace("HostSets");
		}

		if (routeArea.startsWith("Host")) {
			peerStore.updateState({ peerMode: PeerOperationMode.Host });
		} else if (routeArea.startsWith("Solo")) {
			peerStore.updateState({ peerMode: PeerOperationMode.Solo });
		} else if (routeArea.startsWith("Guest")) {
			peerStore.updateState({ peerMode: PeerOperationMode.Guest });
		} else {
			peerStore.updateState({ peerMode: PeerOperationMode.None });
		}
	});
</script>

<QueryClientProvider client={queryClient}>
    <div class="app-container">
		<AuthGate>
			{#snippet authenticated()}
				<TopNavBar />

				{#if router.route.area === "Home"}
					<Home />
				{:else if router.route.area === "HostSets"}
					<SetList />
				{:else if router.route.area === "HostSetView"}
					<SetView setId={parseInt(router.route.params[0])} />
				{:else if router.route.area === "SoloSets"}
					<SetList />
				{:else if router.route.area === "SoloSetView"}
					<SetView setId={parseInt(router.route.params[0])} />
				{:else if router.route.area === "Guest"}
					<SetList />
				{:else}
					<p>Unknown route: {router.route.area}</p>
					<button onclick={() => router.navigate("Home")}>Go Home</button>
				{/if}
			{/snippet}

			{#snippet anonymous()}
				<Login />
			{/snippet}
		</AuthGate>
	</div>
</QueryClientProvider>

<style>
	.app-container {
		height: 100%;
		width: 100%;
		display: flex;
		flex-direction: column;
		box-sizing: border-box;
		padding: 0;
	}
</style>
