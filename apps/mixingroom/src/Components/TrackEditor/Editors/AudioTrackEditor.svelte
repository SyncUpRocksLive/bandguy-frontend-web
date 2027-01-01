<!--
@component
Editor for an audio track: plays the stored file and replaces it. Uploading is immediate, so this editor does
not take part in the track-level save/revert flow.
-->
<script lang="ts">
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import { uploadFilesetData } from '@shared/services/syncuprocks/musician/Api';
	import AudioTrackPreview from '@/Components/TrackEditor/AudioTrackPreview.svelte';
	import { AUDIO_ACCEPT, AUDIO_STORED_LABEL, AUDIO_UPLOAD_TRANSPORT_MAX_BYTES, scanAudioFile } from '@shared/parsers/tracks/AudioTrack';
	import { audioUploadMaxBytes, toMegabytes } from '@/Stores/AudioUploadLimit';
	import TrackMetadata from '@/Components/TrackEditor/TrackMetadata.svelte';
	import { getAudioDurationMs, setAudioDurationMs } from '@/Stores/AudioBlobCache';
	import { msToHMS } from '@shared/display/DisplayHelpers';
	import { toast } from '@shared/ui/stores/Toasts.svelte';

	interface Props {
		track: Track;
	}

	// Uploads are immediate, so the bound track is mutated directly; there is no pending change to save.
	let { track = $bindable() }: Props = $props();

	let busy = $state(false);
	let progress = $state(0);
	let status = $state('');
	let error = $state<string | null>(null);
	let lengthMs = $state<number | null>(null);
	let lengthLoading = $state(false);
	let audioMaxBytes = $state(AUDIO_UPLOAD_TRANSPORT_MAX_BYTES);
	let uploadAbort = $state<AbortController | null>(null);
	let uploadCancelled = $state(false);

	$effect(() => {
		void audioUploadMaxBytes().then((bytes) => (audioMaxBytes = bytes));
	});

	$effect(() => {
		const filesetId = track.fileSetId;
		const version = track.versionNumber;
		if (!filesetId) {
			lengthMs = null;
			lengthLoading = false;
			return;
		}

		let cancelled = false;
		lengthLoading = true;
		void getAudioDurationMs(filesetId, version).then((ms) => {
			if (cancelled) return;
			lengthMs = ms;
			lengthLoading = false;
		});

		return () => {
			cancelled = true;
		};
	});

	async function handleFile(event: Event) {
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0];
		input.value = ''; // re-selecting the same file must still fire change
		if (!file) return;

		error = null;
		busy = true;
		status = 'Checking file';
		progress = 0;
		uploadCancelled = false;

		const controller = new AbortController();
		uploadAbort = controller;

		audioMaxBytes = await audioUploadMaxBytes();

		try {
			const scan = await scanAudioFile(file, (percent) => (progress = percent), audioMaxBytes);
			if (!scan.ok) {
				error = scan.error;
				toast.error(`Could not use "${file.name}"`, scan.error);
				return;
			}

			status = 'Uploading audio';
			progress = 0;

			const upload = await uploadFilesetData(track, file, {
				fileName: file.name,
				signal: controller.signal,
				onProgress: (percent) => (progress = percent)
			});

			if (uploadCancelled) return;

			if (!upload.ok) {
				error = upload.error.message;
				toast.error(`Could not upload "${file.name}"`, upload.error.message);
				return;
			}

			track.fileSetId = upload.value.filesetId;
			track.versionNumber = upload.value.versionNumber;
			track.fileSizeBytes = file.size;
			track.fileUploadedAtMsUtc = Date.now();
			setAudioDurationMs(upload.value.filesetId, upload.value.versionNumber, scan.durationSeconds * 1000);
			lengthMs = scan.durationSeconds * 1000;
			lengthLoading = false;

			status = `Uploaded - ${Math.round(scan.durationSeconds)}s`;
			toast.success(`Audio saved for "${track.name}"`);
		} finally {
			uploadAbort = null;
			busy = false;
		}
	}

	function handleAbortUpload() {
		uploadCancelled = true;
		uploadAbort?.abort();
		status = 'Upload cancelled';
	}
</script>

<div class="audio-editor">
	{#if track.fileSetId}
		<AudioTrackPreview
			filesetId={track.fileSetId}
			fileVersion={track.versionNumber}
			fileName={track.name}
			fileSizeBytes={track.fileSizeBytes}
		/>
	{:else}
		<p class="empty">No audio uploaded for this track yet.</p>
	{/if}

	{#if track.fileSetId}
		<!-- Offset/clip controls will join this row. -->
		<div class="track-facts" aria-live="polite">
			<span class="fact-label">Length</span>
			<span class="fact-value">
				{#if lengthLoading}Reading…{:else if lengthMs !== null}{msToHMS(lengthMs)}{:else}—{/if}
			</span>
		</div>
		<TrackMetadata {track} formatLabel={AUDIO_STORED_LABEL} />
	{/if}

	<div class="audio-upload">
		<label class="btn btn-secondary" class:disabled={busy}>
			{track.fileSetId ? 'Replace audio' : 'Upload audio'}
			<input
				type="file"
				accept={AUDIO_ACCEPT}
				onchange={handleFile}
				disabled={busy}
				hidden
			/>
		</label>
		<span class="hint">mp3, ogg or webm, up to {toMegabytes(audioMaxBytes)} MB / 10 minutes</span>
	</div>

	{#if busy && status}
		<div class="upload-progress">
			<span>{status} - {progress}%</span>
			<progress max="100" value={progress}></progress>
			<button class="btn-cancel" type="button" onclick={handleAbortUpload}>Cancel</button>
		</div>
	{:else if status && !error}
		<span class="status">{status}</span>
	{/if}

	{#if error}
		<span class="error-message" role="alert">{error}</span>
	{/if}
</div>

<style>
	.audio-editor {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.5rem;
	}

	.empty,
	.hint {
		font-size: 0.85rem;
		color: var(--text-muted, #888);
	}

	.track-facts {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
		font-size: 0.9rem;
	}

	.fact-label {
		color: var(--text-muted, #888);
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.03em;
	}

	.fact-value {
		font-variant-numeric: tabular-nums;
	}

	.audio-upload {
		display: flex;
		align-items: baseline;
		gap: 0.5rem;
	}

	.audio-upload label.disabled {
		opacity: 0.6;
		pointer-events: none;
	}

	.upload-progress {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.85rem;
	}

	.upload-progress > span {
		flex: 0 0 100%;
	}

	.upload-progress progress {
		flex: 1 1 auto;
		width: 100%;
	}

	.btn-cancel {
		flex: 0 0 auto;
		border: 1px solid var(--sg-border, #555);
		border-radius: 6px;
		padding: 0.2rem 0.6rem;
		background: transparent;
		color: inherit;
		font-size: 0.85rem;
		cursor: pointer;
	}

	.btn-cancel:hover,
	.btn-cancel:focus-visible {
		background: var(--sg-surface-hover, rgba(255, 255, 255, 0.08));
	}

	.status {
		font-size: 0.85rem;
		color: var(--text-muted, #888);
	}
</style>
