<script lang="ts">
	// Main mixing room components will be added here
	import Header from "./Header.svelte";
	import AuthGate from "@shared/ui/components/AuthGate.svelte";
	import { auth } from "@shared/ui/stores/Auth.svelte";
	import Login from "@shared/ui/components/Login.svelte";
	import ToastHost from "@shared/ui/components/ToastHost.svelte";
	import type { Component } from "svelte";
	import { router } from "./Router.svelte";
	import type { ViewArea } from "./Router.svelte";

	const JAM_URL = "/jam";

	const areaLoaders: Record<ViewArea, () => Promise<{ default: Component<any, any, any> }>> = {
		Home: () => import("./Areas/Home.svelte"),
		SongLibrary: () => import("./Areas/SongLibrary.svelte"),
		Setlists: () => import("./Areas/Setlists.svelte"),
		News: () => import("./Areas/News.svelte")
	};
</script>

<Header />

<ToastHost />

<AuthGate>
	{#snippet authenticated()}
		{#if auth.canAccessMixingStation}
			{#await areaLoaders[router.route.area]()}
				<!-- only show loading spinner if taking > 4 secs... -->
			{:then module}
				<svelte:component this={module.default} params={router.route.params} />
			{:catch}
				<p>Could not load view {router.route.area}</p>
				<button onclick={() => router.navigate("Home")}>Go Home</button>
			{/await}
		{:else}
			<section class="no-access">
				<h2>Welcome to the Sync Up Rocks Beta!</h2>
				<p>
					The Mixing Room is in closed beta right now—head over to our
					<a href="/development.html">Backstage Access page</a>
					to hop into Discord for access or report any bugs you run into.
				</p>
				<p>Live jam sessions are open and ready to go:</p>
				<a href={JAM_URL}>Join a jam</a>
			</section>
		{/if}
	{/snippet}

	{#snippet anonymous()}
		<Login />
	{/snippet}
</AuthGate>

<footer id="spacer"></footer>

<style>
	:global(body) {
		margin: 0;
		padding: 0;
	}

	footer {
		grid-area: spacer;
	}

	.no-access {
		max-width: 32rem;
		margin: 3rem auto;
		padding: 2rem;
		border: 1px solid var(--sg-border);
		border-radius: 12px;
		background: var(--sg-surface);
		box-shadow: 0 18px 40px var(--sg-shadow);
		color: var(--sg-text);
		text-align: center;
	}

	.no-access h2 {
		margin-top: 0;
		margin-bottom: 0.5rem;
		font-size: 1.4rem;
		line-height: 118%;
		letter-spacing: -0.24px;
		color: var(--sg-text-strong);
	}

	.no-access p {
		margin: 0.5rem 0;
		font-size: 0.9rem;
		line-height: 1.4;
		color: var(--sg-text-muted);
	}

	.no-access code {
		padding: 2px 6px;
		border-radius: 4px;
		background: var(--sg-surface-sunken);
		color: var(--sg-text);
		font-size: 0.85rem;
	}

	.no-access a {
		display: inline-block;
		margin-top: 1.5rem;
		padding: 0.6rem 1.5rem;
		border-radius: 6px;
		background: var(--sg-accent);
		color: var(--sg-accent-contrast);
		font-size: 1rem;
		font-weight: 700;
		text-decoration: none;
		transition: background-color 0.2s ease;
	}

	.no-access a:hover,
	.no-access a:focus-visible {
		background: var(--sg-accent-hover);
		color: var(--sg-accent-contrast);
	}
</style>
