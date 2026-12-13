<script lang="ts">
	import SharedAppHeader from "@shared/ui/components/SharedAppHeader.svelte";
	import UserProfile from "@shared/ui/components/UserProfile.svelte";
	import type { HeaderNavigationItem } from "@shared/ui/components/HeaderNavigation";
	import { router } from "@/Router.svelte";

	const navigation: HeaderNavigationItem[] = [
		{ label: "MIXING ROOM", ...router.linkTo("Home") },
		{ label: "SONG LIBRARY", ...router.linkTo("SongLibrary") },
		{ label: "SETLISTS", ...router.linkTo("Setlists") },
		{ label: "NOTES", ...router.linkTo("Notes") },
		{ label: "JAM", href: "/jam" }
	];
</script>

<SharedAppHeader {navigation}>
	{#snippet profile()}
		<UserProfile />
	{/snippet}
</SharedAppHeader>
