<!--
@component
HTML5 player for a stored audio track, with a download link.

The file is fetched as a blob through the authenticated API (never straight from S3) and kept in an in-memory
cache for the session so flipping between tracks does not refetch. Nothing is written to localStorage or
IndexedDB - persistence buys little here and the origin storage quota would be spent on audio.
-->
<script lang="ts">
	import { getFilesetDataByVersion } from '@shared/services/syncuprocks/musician/Api';
	import { songPlayback } from '@/Stores/SongPlayback.svelte';
	import { formatBytes } from '@shared/display/DisplayHelpers';

	interface Props {
		filesetId: number;
		fileVersion?: number;
		fileName?: string;
		fileSizeBytes?: number;
	}

	const { filesetId, fileVersion, fileName = 'audio-track', fileSizeBytes }: Props = $props();

	// Session cache of decoded blobs, keyed by version. Blobs survive without holding a URL alive.
	const blobCache = new Map<string, Blob>();

	let source = $state<string | null>(null);
	let error = $state<string | null>(null);
	let attempt = $state(0);
	let audioElement = $state<HTMLAudioElement | null>(null);

	// While this player exists it is the song clock; the cue timeline at the top mirrors it.
	$effect(() => {
		songPlayback.registerAudio(audioElement);

		return () => songPlayback.registerAudio(null);
	});

	function syncPosition(element: HTMLAudioElement) {
		songPlayback.setPosition(element.currentTime * 1000);
	}

	const cacheKey = $derived(`${filesetId}:${fileVersion ?? 'latest'}`);

	const downloadName = $derived(`${toFileName(fileName)}.webm`);

	$effect(() => {
		let cancelled = false;
		let url: string | null = null;
		const key = cacheKey;
		attempt; // re-run on retry

		source = null;
		error = null;

		async function load() {
			let blob = blobCache.get(key);

			if (!blob) {
				const result = await getFilesetDataByVersion(filesetId, fileVersion);
				if (cancelled) return;

				if (!result.ok) {
					error = result.error.message;
					return;
				}

				blob = result.value;
				blobCache.set(key, blob);
			}

			url = URL.createObjectURL(blob);
			source = url;
		}

		void load();

		return () => {
			cancelled = true;
			if (url) URL.revokeObjectURL(url);
		};
	});

	function toFileName(name: string) {
		const cleaned = name.trim().replace(/[^\w\-. ]+/g, '_').replace(/\s+/g, ' ');

		return cleaned.length > 0 ? cleaned : 'audio-track';
	}

	function retry() {
		blobCache.delete(cacheKey);
		attempt++;
	}

</script>

<div class="audio-preview">
	<div class="audio-header">
		<span class="audio-name">{fileName}</span>
		<span class="audio-meta">{formatBytes(fileSizeBytes)}</span>

		{#if source}
			<a class="audio-download" href={source} download={downloadName}>Download</a>
		{/if}
	</div>

	{#if error}
		<span class="error-message">Could not load the audio: {error}</span>
		<button type="button" class="btn-link" onclick={retry}>Retry</button>
	{:else if source}
		<!-- svelte-ignore a11y_media_has_caption -->
		<audio
			bind:this={audioElement}
			controls
			preload="metadata"
			src={source}
			ontimeupdate={(event) => syncPosition(event.currentTarget)}
			onseeked={(event) => syncPosition(event.currentTarget)}
			onplay={() => songPlayback.setPlaying(true)}
			onpause={() => songPlayback.setPlaying(false)}
			onended={() => songPlayback.setPlaying(false)}
		></audio>
	{:else}
		<span class="loading">Loading audio…</span>
	{/if}
</div>

<style>
	.audio-preview {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		margin: 0.5rem 0;
	}

	.audio-header {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		font-size: 0.9rem;
	}

	.audio-name {
		font-weight: 600;
	}

	.audio-meta {
		color: var(--text-muted, #888);
	}

	.audio-download {
		margin-left: auto;
		font-size: 0.85rem;
	}

	.audio-preview audio {
		width: 100%;
	}

	.loading {
		font-size: 0.85rem;
		color: var(--text-muted, #888);
	}

	.btn-link {
		align-self: flex-start;
		background: none;
		border: none;
		padding: 0;
		font-size: 0.85rem;
		text-decoration: underline;
		cursor: pointer;
		color: inherit;
	}
</style>
