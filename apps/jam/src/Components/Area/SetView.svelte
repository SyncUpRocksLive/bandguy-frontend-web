<script lang="ts">
	import { onDestroy } from "svelte";
	import { createQuery } from "@tanstack/svelte-query";
	import { syncStore } from "@/Stores/SyncStore.svelte";
	import { peerStore } from "@/Stores/PeerStore.svelte";
	import { PeerOperationMode, SongPlayStatus } from "@/Types/Types";
	import { LogInfo, LogVerbose } from "@shared/services/Logger";
	import SongView from "@/Components/SongPlayback/SongView.svelte";
	import { librarySource } from "@/Stores/LibrarySource.svelte";
	import type { Song } from "@shared/services/syncuprocks/musician/Types";

	interface Props {
		setId: number;
	}

	let { setId }: Props = $props();

	// Host owns room audio. A jam guest routed into SoloSetView keeps its channel detail,
	// so Solo + channel = guest display, not an audio owner.
	const ownsAudio = $derived(
		$peerStore.peerMode === PeerOperationMode.Host ||
		($peerStore.peerMode === PeerOperationMode.Solo && !$peerStore.peerChannelDetail),
	);

	const query = createQuery(() => ({
		queryKey: ["setlist", $librarySource.key, $syncStore.currentSetId],
		queryFn: async () => {
			if (!$syncStore.currentSetId) return null;
			LogVerbose(
				`Downloading set overview for setId=${$syncStore.currentSetId}`,
			);
			return await $librarySource.getSetComplete($syncStore.currentSetId);
		},
		refetchInterval: false,
		staleTime: 0,
		refetchOnMount: "always",
		refetchOnWindowFocus: false,
		enabled: !!$syncStore.currentSetId,
	}));

	function loadSong(song: Song) {
		if ($syncStore.currentSongId === song.id) {
			syncStore.updateState({ songPlayStatus: SongPlayStatus.Play });
			return;
		}

		syncStore.updateState({
			currentSongId: song.id,
			currentSong: song,
			playbackTimeMilliseconds: 0,
			songPlayStatus: SongPlayStatus.Play,
		});

		syncStore.ensureCurrentSongLoaded({ loadAudio: ownsAudio });
	}

	function playSong() {
		syncStore.updateState({ songPlayStatus: SongPlayStatus.Play });
	}

	function pauseSong() {
		syncStore.updateState({ songPlayStatus: SongPlayStatus.Pause });
	}

	function nextSong() {
		if (
			query.isLoading ||
			!query.data ||
			!query.data.ok ||
			query.data.value.songs.length === 0
		) {
			LogInfo("No Valid State");
			return;
		}

		let nextSong: Song | undefined = undefined;
		if (!$syncStore.currentSong) {
			nextSong = query.data.value.songs[0];
		} else {
			const currentIndex = query.data.value.songs.indexOf(
				$syncStore.currentSong,
			);
			if (currentIndex < 0) {
				nextSong = query.data.value.songs[0];
			} else if (currentIndex + 1 >= query.data.value.songs.length) {
				// Reach end, stop
				pauseSong();
				return;
			} else {
				nextSong = query.data.value.songs[currentIndex + 1];
			}
		}

		// TODO: Scroll into view
		loadSong(nextSong);
	}

	// Update state
	$effect(() => {
		syncStore.updateState({ currentSetId: setId });
	});

	onDestroy(() => {
		LogInfo("SetView::onDestroy: Cleaning up syncstore state");
		syncStore.updateState({
			currentSetId: undefined,
			currentSongId: undefined,
			currentSong: undefined,
			currentSongMarkers: undefined,
			playbackTimeMilliseconds: 0,
			songPlayStatus: SongPlayStatus.Stop,
		});
	});

	const errorMessage = $derived.by(() => {
		if (!query.isLoading) {
			if (query.isError) {
				return query.error.message;
			} else if (!query.data) {
				return "No Data Loaded";
			} else if (query.data.ok === false) {
				return query.data.error ?? "Unknown Error";
			}
		}

		return undefined;
	});

	function scrollIfActive(node: HTMLElement, isActive: boolean) {
		if (isActive) {
			node.scrollIntoView({ behavior: "smooth", block: "nearest" });
		}

		return {
			update(nextActive: boolean) {
				if (nextActive) {
					node.scrollIntoView({
						behavior: "smooth",
						block: "nearest",
					});
				}
			},
		};
	}
</script>

<div class="set-view">
	{#if query.isLoading}
		<div>Loading set...</div>
	{:else if errorMessage}
		<div>Error: {errorMessage}</div>
	{:else if query.data && query.data.ok}
		<div class="set-container">
			<!-- Sidebar with controls and song list -->
			<div class="sidebar">
				<div class="controls">
					<button
						class="control-btn play-btn"
						class:pulse={$syncStore.songPlayStatus ===
							SongPlayStatus.Play}
						onclick={playSong}
						title="Start playing"
					>
						▶
					</button>
					<button
						class="control-btn"
						onclick={pauseSong}
						title="Pause Playback"
					>
						⏸
					</button>
					<button class="control-btn" onclick={nextSong} title="Next">
						⏭
					</button>
				</div>

				<div class="song-list">
					<ul>
						{#each query.data.value.songs as song (song.id)}
							<li>
								<button
									class="song-btn"
									class:active={$syncStore.currentSongId ===
										song.id}
									use:scrollIfActive={$syncStore.currentSongId ===
										song.id}
									onclick={() => loadSong(song)}
									title={`Play ${song.name || "?"}`}
								>
									▶ {song.name || "?"}
								</button>
							</li>
						{/each}
					</ul>
				</div>
			</div>

			<!-- Main content area -->
			<div class="main-content">
				{#if $syncStore.currentSongId}
					<SongView song={$syncStore.currentSong!} ownsAudio={ownsAudio} />
				{:else}
					<div class="no-song">Select a song to begin</div>
				{/if}
			</div>
		</div>
	{:else}
		<div>No set data</div>
	{/if}
</div>

<style>
	.set-view {
		/* background-color: rgba(0, 255, 255, 0.132);
		width: 100%;
		height: 100%;
		display: flex;
		flex-direction: column; */
		flex: 1;
		display: flex;
		flex-direction: column;
		background-color: transparent;
		padding: 0;
		color: var(--sg-text-strong);
		overflow: hidden !important;
		overscroll-behavior: none;
	}

	.set-container {
		display: flex;
		flex: 1;
		overflow-y: auto;
	}

	.sidebar {
		flex: 0 0 220px;
		background: var(--sg-surface-sunken);
		display: flex;
		flex-direction: column;
		border-right: 1px solid var(--sg-border-subtle);
		overflow-y: hidden;
	}

	.controls {
		padding: 5px;
		border-bottom: 1px solid var(--sg-border-subtle);
		display: flex;
		gap: 5px;
		justify-content: center;
	}

	.control-btn {
		padding: 8px 15px;
		background-color: var(--sg-surface-raised);
		color: var(--sg-text-strong);
		border: none;
		border-radius: 4px;
		cursor: pointer;
		font-size: 1.2rem;
	}

	.control-btn:hover {
		background-color: var(--sg-surface-hover);
	}

	.play-btn.pulse {
		animation: pulse 1s infinite;
	}

	@keyframes pulse {
		0% {
			opacity: 1;
		}
		50% {
			opacity: 0.7;
		}
		100% {
			opacity: 1;
		}
	}

	.song-list {
		flex: 1;
		overflow-y: auto;
		padding: 5px;
	}

	.song-list ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.song-list li {
		margin: 2px 0;
	}

	.song-btn {
		width: 100%;
		padding: 8px 10px;
		background-color: var(--sg-surface-raised);
		color: var(--sg-text-strong);
		border: none;
		text-align: left;
		cursor: pointer;
		font-size: 0.9rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		border-radius: 0;
		opacity: 0.4;
	}

	.song-btn:hover {
		background-color: var(--sg-surface-hover);
		opacity: 1;
	}

	.song-btn.active {
		background-color: var(--sg-accent);
		opacity: 0.85;
	}

	.main-content {
		flex: 1;
		min-width: 0;
		background: var(--sg-surface-sunken);
		display: flex;
		flex-direction: column;
	}

	.no-song {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 100%;
		color: var(--sg-text-strong);
		font-size: 1.2rem;
	}
</style>
