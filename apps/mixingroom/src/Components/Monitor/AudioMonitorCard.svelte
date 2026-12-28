<script lang="ts">
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import { getAudioBlob, invalidateAudioBlob } from '@/Stores/AudioBlobCache';
	import { songPlayback } from '@/Stores/SongPlayback.svelte';
	import { formatBytes } from '@shared/display/DisplayHelpers';

	interface Props {
		track: Track;
	}

	let { track }: Props = $props();

	let source = $state<string | null>(null);
	let error = $state<string | null>(null);
	let attempt = $state(0);
	let audioElement = $state<HTMLAudioElement | null>(null);

	// While this element is mounted it is the song clock; the dock header and every editor share it.
	$effect(() => {
		songPlayback.registerAudio(audioElement);
		return () => songPlayback.registerAudio(null);
	});

	$effect(() => {
		let cancelled = false;
		let url: string | null = null;

		const filesetId = track.fileSetId;
		const version = track.versionNumber;
		attempt; // re-run on retry

		source = null;
		error = null;

		if (!filesetId) return;

		async function load() {
			const result = await getAudioBlob(filesetId!, version);
			if (cancelled) return;

			if (!result.ok) {
				error = result.error.message;
				return;
			}

			url = URL.createObjectURL(result.value);
			source = url;
		}

		void load();

		return () => {
			cancelled = true;
			if (url) URL.revokeObjectURL(url);
		};
	});

	function syncPosition(element: HTMLAudioElement) {
		songPlayback.setPosition(element.currentTime * 1000);
	}

	function handleLoadedMetadata(element: HTMLAudioElement) {
		songPlayback.seek(songPlayback.positionMs);
	}

	function retry() {
		if (track.fileSetId) invalidateAudioBlob(track.fileSetId, track.versionNumber);
		attempt += 1;
	}
</script>

<div class="audio-monitor">
	{#if !track.fileSetId}
		<p class="empty">No audio uploaded for this track.</p>
	{:else if error}
		<div class="error-row">
			<span class="error">{error}</span>
			<button type="button" class="retry" onclick={retry}>Retry</button>
		</div>
	{:else if source}
		<!-- svelte-ignore a11y_media_has_caption -->
		<audio
			bind:this={audioElement}
			src={source}
			controls
			preload="metadata"
			ontimeupdate={(event) => syncPosition(event.currentTarget)}
			onseeked={(event) => syncPosition(event.currentTarget)}
			onloadedmetadata={(event) => handleLoadedMetadata(event.currentTarget)}
			onplay={() => songPlayback.setPlaying(true)}
			onpause={() => songPlayback.setPlaying(false)}
			onended={() => songPlayback.setPlaying(false)}
		></audio>
		<span class="meta">{formatBytes(track.fileSizeBytes)}</span>
	{:else}
		<p class="empty">Loading audio…</p>
	{/if}
</div>

<style>
	.audio-monitor {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}

	audio {
		width: 100%;
		height: 32px;
	}

	.empty,
	.error {
		margin: 0;
		font-size: 12px;
	}

	.empty {
		color: var(--ed-text-muted);
	}

	.error {
		color: var(--ed-danger);
	}

	.error-row {
		display: flex;
		align-items: baseline;
		gap: 8px;
	}

	.retry {
		padding: 1px 6px;
		border: 1px solid var(--ed-border);
		border-radius: 3px;
		background: var(--ed-bg);
		color: var(--ed-text);
		cursor: pointer;
		font: inherit;
		font-size: 11px;
	}

	.meta {
		color: var(--ed-text-faint);
		font-size: 10px;
	}
</style>
