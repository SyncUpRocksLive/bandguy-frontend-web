<script lang="ts">
	import { onMount } from "svelte";
	import { syncStore } from "@/Stores/SyncStore.svelte";
	import type { Song } from "@shared/services/syncuprocks/musician/Types";
	import BasicLyricViewer from "./BasicLyricViewer.svelte";
	import StaticTextViewer from "./StaticTextViewer.svelte";
	import CueTrackBar from "./CueTrackBar.svelte";
	import HostAudioPlayer from "./HostAudioPlayer.svelte";
	import DrumTabViewer from "./DrumTabViewer.svelte";
	import { readDrumAlignment } from '@shared/parsers/tracks/DrumAlignment';
	import { SongPlayStatus } from "@/Types/Types";

	interface Props {
		song: Song;
		readOnly?: boolean;
		/** This device owns room audio (jam host or solo device); only it fetches and plays the audio track. */
		ownsAudio?: boolean;
	}

	let { song, readOnly = false, ownsAudio = false }: Props = $props();

	const audioBlob = $derived.by(() => {
		const audio = ($syncStore.currentSongTracks ?? []).find((track) => track.data?.type === "audio");
		return audio?.data?.type === "audio" ? audio.data.content : null;
	});
	const displayTracks = $derived(
		($syncStore.currentSongTracks ?? []).filter(
			(track) =>
				track.error ||
				track.loading ||
				track.data?.type === "lyrics" ||
				track.data?.type === "text" ||
				track.data?.type === "drumtab",
		),
	);

	function seekTo(timeMs: number) {
		syncStore.updateState({ playbackTimeMilliseconds: timeMs });
	}

</script>

<div class="song-view">
	<div class="cue-bar-container">
		<CueTrackBar
			markers={$syncStore.currentSongMarkers ?? []}
			durationMs={song.durationMilliseconds}
			playbackTime={$syncStore.playbackTimeMilliseconds}
			readOnly={readOnly}
			onSeek={seekTo}
		/>
	</div>

	{#if !readOnly && ownsAudio && audioBlob}
		<HostAudioPlayer
			blob={audioBlob}
			playbackTimeMs={$syncStore.playbackTimeMilliseconds}
			playing={$syncStore.songPlayStatus === SongPlayStatus.Play}
		/>
	{/if}

	{#if $syncStore.currentSong && $syncStore.currentSongTracks}
		{#each displayTracks as track (track.id)}
			{@const meta = $syncStore.currentSong.tracks.find(
				(t) => t.id === track.id,
			)!}

			<div class="lyrics-container">
				{#if track.error}
					Failed loading {meta.name}: {track.error}
				{:else if !track.loading && track.data?.type === "lyrics"}
					{#if meta.format === "Lyric"}
						<BasicLyricViewer
							lyrics={track.data.content}
							tick={$syncStore.playbackTimeMilliseconds}
						/>
					{/if}
				{:else if !track.loading && track.data?.type === "text"}
					<StaticTextViewer
						text={track.data.content}
						track={meta}
						cueMarkers={$syncStore.currentSongMarkers ?? []}
						tick={$syncStore.playbackTimeMilliseconds}
					/>
				{:else if !track.loading && track.data?.type === "drumtab"}
					<DrumTabViewer
						pattern={track.data.content}
						alignment={readDrumAlignment(meta.configuration).alignment}
						playbackTimeMs={$syncStore.playbackTimeMilliseconds}
						playing={$syncStore.songPlayStatus === SongPlayStatus.Play}
						onSeek={readOnly ? undefined : seekTo}
					/>
				{/if}
			</div>
		{/each}

		<!-- <Metronome mode='tablet' /> -->
	{/if}
</div>

<style>
	.cue-bar-container {
		margin-bottom: 10px;
	}

	.song-view {
		display: flex;
		flex-direction: column;
		height: 100%;
		min-width: 0;
		padding: 2px;
		color: var(--sg-text-strong);
	}

	.song-header {
		margin-bottom: 20px;
	}

	.song-header h2 {
		margin: 0 0 10px 0;
		font-size: 1.5rem;
	}

	.artist {
		margin: 0;
		color: var(--sg-text-muted);
		font-style: italic;
	}

	.time-display {
		text-align: center;
		font-size: 1.1rem;
		font-weight: bold;
	}

	.controls {
		display: flex;
		gap: 10px;
		justify-content: center;
	}

	.control-btn {
		padding: 8px 16px;
		background-color: var(--sg-surface-raised);
		color: var(--sg-text-strong);
		border: none;
		border-radius: 4px;
		cursor: pointer;
		font-size: 1rem;
	}

	.control-btn:hover:not(:disabled) {
		background-color: var(--sg-surface-hover);
	}

	.control-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.video-container {
		flex: 1;
		margin-bottom: 20px;
		display: flex;
		justify-content: center;
		align-items: center;
		background: var(--sg-surface-sunken);
		border-radius: 8px;
		min-height: 300px;
	}

	.video-container video {
		max-width: 100%;
		max-height: 100%;
		border-radius: 8px;
	}

	.no-video {
		text-align: center;
		color: var(--sg-text-muted);
	}

	.lyrics-container {
		flex: 1;
		background: var(--sg-surface-sunken);
		border-radius: 8px;
		padding: 2px;
		overflow-y: auto;
	}

	.lyrics pre {
		margin: 0;
		white-space: pre-wrap;
		font-family: inherit;
		line-height: 1.5;
	}

	.no-lyrics {
		display: flex;
		justify-content: center;
		align-items: center;
		height: 100%;
		color: var(--sg-text-muted);
	}
</style>
