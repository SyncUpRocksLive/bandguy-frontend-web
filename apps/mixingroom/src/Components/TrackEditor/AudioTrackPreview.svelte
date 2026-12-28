<!--
@component
File details for a stored audio track, with a download link.

Playback lives in the Song Monitor dock, which owns the one audio element and the song clock. This panel only
loads the current version through the authenticated API (shared session cache) so it can offer a download.
-->
<script lang="ts">
	import { getAudioBlob, invalidateAudioBlob } from '@/Stores/AudioBlobCache';
	import { formatBytes } from '@shared/display/DisplayHelpers';

	interface Props {
		filesetId: number;
		fileVersion?: number;
		fileName?: string;
		fileSizeBytes?: number;
	}

	const { filesetId, fileVersion, fileName = 'audio-track', fileSizeBytes }: Props = $props();

	let source = $state<string | null>(null);
	let error = $state<string | null>(null);
	let attempt = $state(0);

	const downloadName = $derived(`${toFileName(fileName)}.webm`);

	$effect(() => {
		let cancelled = false;
		let url: string | null = null;
		const version = fileVersion;
		attempt; // re-run on retry

		source = null;
		error = null;

		async function load() {
			const result = await getAudioBlob(filesetId, version);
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

	function toFileName(name: string) {
		const cleaned = name.trim().replace(/[^\w\-. ]+/g, '_').replace(/\s+/g, ' ');

		return cleaned.length > 0 ? cleaned : 'audio-track';
	}

	function retry() {
		invalidateAudioBlob(filesetId, fileVersion);
		attempt += 1;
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
	{:else if !source}
		<span class="loading">Loading audio…</span>
	{/if}

	<p class="monitor-hint">Audio plays in the Song Monitor below, so it keeps playing while you edit other tracks.</p>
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

	.loading {
		font-size: 0.85rem;
		color: var(--text-muted, #888);
	}

	.monitor-hint {
		margin: 0;
		font-size: 0.8rem;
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
