<script lang="ts">
	import SharedAppHeader from "@shared/ui/components/SharedAppHeader.svelte";
	import UserProfile from "@shared/ui/components/UserProfile.svelte";
	import AppVersionInfo from "@shared/ui/components/AppVersionInfo.svelte";
	import ThemeSwitcher from "@shared/ui/components/ThemeSwitcher.svelte";
	import type { HeaderNavigationItem } from "@shared/ui/components/HeaderNavigation";
	import { router } from "@/Router.svelte";
	import { themeStore } from "@/theme.svelte";

	const navigation: HeaderNavigationItem[] = [
		{
			label: "MIXING ROOM",
			...router.linkTo("Home"),
			children: [
				{ label: "SONG LIBRARY", ...router.linkTo("SongLibrary") },
				{ label: "SETLISTS", ...router.linkTo("Setlists") },
				{ label: "NEWS!", ...router.linkTo("News") }
			]
		},
		{ label: "JAM", href: "/jam" }
	];

	// Static pages served from the site root, outside the mixing room base path.
	const siteLinks = [
		{ label: "PRIVACY", href: "/privacy.html" },
		{ label: "TERMS OF SERVICE", href: "/terms-of-service.html" },
		{ label: "DEVELOPMENT", href: "/development.html" }
	];
</script>

<SharedAppHeader {navigation}>
	{#snippet actions()}
		<ThemeSwitcher store={themeStore} />
	{/snippet}

	{#snippet profile()}
		<UserProfile />
	{/snippet}

	{#snippet footer()}
		<nav class="site-links" aria-label="Site links">
			<span>LINKS</span>
			{#each siteLinks as link (link.href)}
				<a href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a>
			{/each}
		</nav>
		<AppVersionInfo />
	{/snippet}
</SharedAppHeader>

<style>
	.site-links {
		display: flex;
		flex-direction: column;
		gap: 2px;
		border-top: 1px solid var(--sg-border-subtle);
		padding: 10px 16px;
	}

	.site-links span {
		color: var(--sg-text-muted);
		font-size: 0.7rem;
		font-weight: 700;
		letter-spacing: 0.12em;
	}

	.site-links a {
		padding: 4px 0;
		color: var(--sg-text-muted);
		font-size: 0.8rem;
		text-decoration: none;
	}

	.site-links a:hover,
	.site-links a:focus-visible {
		color: var(--sg-text-strong);
		text-decoration: underline;
	}
</style>
