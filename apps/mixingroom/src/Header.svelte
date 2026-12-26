<script lang="ts">
	import SharedAppHeader from "@shared/ui/components/SharedAppHeader.svelte";
	import UserProfile from "@shared/ui/components/UserProfile.svelte";
	import AppVersionInfo from "@shared/ui/components/AppVersionInfo.svelte";
	import ThemeSwitcher from "@shared/ui/components/ThemeSwitcher.svelte";
	import type { HeaderNavigationItem } from "@shared/ui/components/HeaderNavigation";
	import { router } from "@/Router.svelte";
	import { themeStore } from "@/theme.svelte";

	const navigation: HeaderNavigationItem[] = [
		{ label: "MIXING ROOM", ...router.linkTo("Home") },
		{ label: "SONG LIBRARY", ...router.linkTo("SongLibrary") },
		{ label: "SETLISTS", ...router.linkTo("Setlists") },
		{ label: "NOTES", ...router.linkTo("Notes") },
		{ label: "JAM", href: "/jam" }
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
		<AppVersionInfo />
	{/snippet}
</SharedAppHeader>
