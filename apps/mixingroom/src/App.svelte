<script lang="ts">
	// Main mixing room components will be added here
	import Header from "./Header.svelte";
	import { auth } from "@shared/ui/stores/Auth.svelte";
	import Login from "@shared/ui/components/Login.svelte";
	import { router } from "./Router.svelte";

	const JAM_URL = "/jam";
</script>

<Header />

{#if auth.isAuthenticated === true && auth.canAccessMixingStation}
	{#await import(`./Areas/${router.route.area}.svelte`)}
		<!-- only show loading spinner if taking > 4 secs... -->
	{:then module}
		<svelte:component this={module.default} params={router.route.params} />
	{:catch}
		<p>Could not load view {router.route.area}</p>
		<button onclick={() => router.navigate("Home")}>Go Home</button>
	{/await}
{:else if auth.isAuthenticated === true}
	<section class="no-access">
		<h2>Mixing Room access required</h2>
		<p>Your account can join jams, but has not been granted access to the mixing station yet.</p>
		<p>Ask an administrator to add the <code>mixing-station</code> role to your account, or head to Jam and join a session from there.</p>
		<a href={JAM_URL}>Join a jam</a>
	</section>
{:else}
	<Login />
{/if}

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
		border: 1px solid rgba(100, 150, 200, 0.3);
		border-radius: 12px;
		background: rgba(33, 53, 71, 0.8);
		box-shadow: 0 18px 40px rgba(0, 0, 0, 0.35);
		color: #e0e0e0;
		text-align: center;
	}

	.no-access h2 {
		margin-top: 0;
		margin-bottom: 0.5rem;
		font-size: 1.4rem;
		line-height: 118%;
		letter-spacing: -0.24px;
		color: #ffffff;
	}

	.no-access p {
		margin: 0.5rem 0;
		font-size: 0.9rem;
		line-height: 1.4;
		color: #a0a0a0;
	}

	.no-access code {
		padding: 2px 6px;
		border-radius: 4px;
		background: rgba(0, 0, 0, 0.35);
		color: #e0e0e0;
		font-size: 0.85rem;
	}

	.no-access a {
		display: inline-block;
		margin-top: 1.5rem;
		padding: 0.6rem 1.5rem;
		border-radius: 6px;
		background: #239fc4;
		color: #ffffff;
		font-size: 1rem;
		font-weight: 700;
		text-decoration: none;
		transition: background-color 0.2s ease;
	}

	.no-access a:hover,
	.no-access a:focus-visible {
		background: #1a7a9a;
		color: #ffffff;
	}
</style>
