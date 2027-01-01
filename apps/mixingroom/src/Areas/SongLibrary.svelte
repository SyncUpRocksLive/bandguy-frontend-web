<script lang="ts">
	import { auth } from "@shared/ui/stores/Auth.svelte";
	import { formatBytes, msToHMS } from "@shared/display/DisplayHelpers";
	import { deleteSong, getSongExportUrl, getSongsOverview } from "@shared/services/syncuprocks/musician/Api";
	import type { SongOverview } from "@shared/services/syncuprocks/musician/Types";
	import BasicTableEdit, { type TableConfig } from "@/Components/BasicTableEdit.svelte";
	import { router } from "@/Router.svelte";
	import SongEditor from "./Components/SongLibrary/SongEditor.svelte";
	import Upload from "./Components/SongLibrary/Upload.svelte";
	import { downloadArchive } from "./Components/Download";

	let tableRef: BasicTableEdit;
	let songs: SongOverview[] = [];
	let selectedSong: SongOverview | null = null;
	let loading = false;
	let error: string | null = null;
	let nextTempId = -1;

	// Table configuration
	const tableConfig: TableConfig<SongOverview> = {
		columns: [
			{
				key: 'name',
				header: 'Song Name',
				width: '2fr',
				editable: true,
				display: (song) => song.name,
				searchable: true
			},
			{
				key: 'duration',
				header: 'Duration',
				width: '0.75fr',
				display: (song) => song.durationMs ? msToHMS(song.durationMs) : ''
			},
			{
				key: 'totalSizeBytes',
				header: 'Size',
				width: '0.6fr',
				display: (song) => formatBytes(song.totalSizeBytes)
			},
			{
				key: 'createdAtMsUtc',
				header: 'Created',
				width: '1fr',
				display: (song) => song.createdAtMsUtc ? new Date(song.createdAtMsUtc).toLocaleDateString() : ''
			},
		],
		searchPlaceholder: 'Search songs...',
		createButtonText: 'Create New',
		deleteButtonText: 'Delete',
		confirmDeleteMessage: (song) => `Are you sure you want to delete "${song.name}"? Important: all tracks will be deleted - this is not undoable`,
		confirmExportMessage: (song) => `Export "${song.name}" and its tracks to a zip archive? This downloads the full song.`,
		getItemId: (song) => song.id,
		getItemDisplayName: (song) => song.name
	};

	// Reactive statement to fetch songs when user changes
	$: if (auth.user?.userId) {
		console.log('SongLibrary::fetchSongs() Auth user changed, fetching songs for userId:', auth.user.userId);
		fetchSongs();
	} else {
		console.log('SongLibrary::fetchSongs() No auth user or userId, auth.user:', auth.user);
	}

	async function fetchSongs() {
		if (!auth.user?.userId) {
			console.log('SongLibrary::fetchSongs() fetchSongs called but no userId');
			return;
		}

		console.log('SongLibrary::fetchSongs() fetchSongs called with userId:', auth.user.userId);
		loading = true;
		error = null;
		try {
			const result = await getSongsOverview();
			console.log('SongLibrary::fetchSongs() getSongsOverview result:', result);
			if (result.ok) {
				songs = result.value.sort((a, b) => a.name.localeCompare(b.name));
				console.log('SongLibrary::fetchSongs() Songs loaded:', songs.length);
			} else {
				error = result.error.message;
				console.error('SongLibrary::fetchSongs() Error loading songs:', error);
			}
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unknown error';
			console.error('SongLibrary::fetchSongs() Exception in fetchSongs:', err);
		} finally {
			loading = false;
		}
	}

	function handleTableCreate() {
		router.navigate('SongLibrary', ['create']);
	}

	async function handleTableDelete(item: SongOverview) {
		if (!auth.user?.userId) 
			return;

		if (item.id <= 0) {
			songs = songs.filter(s => s.id !== item.id);
			return;
		}

		console.log('Deleting song:', item.id);
	
		loading = true;
		error = null;
		try {
			const result = await deleteSong(item.id);
			if (result.ok) {
				songs = [...songs.filter(s => s.id !== item.id)];
			} else {
				error = result.error.message;
			}
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unknown error';
		} finally {
			loading = false;
		}

		selectedSong = null;
	}

	function handleTableOpen(item: SongOverview) {
		console.log('Opening song:', item);
		router.navigate('SongLibrary', [`${item.id}`]);
	}

	function handleTableExport(item: SongOverview) {
		if (item.id <= 0) return;
		downloadArchive(getSongExportUrl(item.id));
	}

</script>

<div class="setlist-library">

	{#if router.route.params && router.route.params.length > 0}
		<SongEditor 
			songId={Number.isInteger(+router.route.params[0]) ? parseInt(router.route.params[0], 10) : undefined} 
		/>
	{:else}
	<section class="song-library-header">
		<Upload onimported={fetchSongs} />
	</section>

	<BasicTableEdit
		bind:this={tableRef}
		bind:items={songs}
		config={tableConfig}
		bind:loading={loading}
		bind:error={error}
		bind:selectedItem={selectedSong}
		oncreate={handleTableCreate}
		ondelete={handleTableDelete}
		onopen={handleTableOpen}
		onexport={handleTableExport}
	/>
	{/if}
</div>

<style>
	.setlist-library {
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: 0 2rem;
		margin: 0;
	}

	.song-library-header {
		flex-shrink: 0;
		margin-bottom: 1.5rem;
	}

</style>
