<!--
@component
Model dialog used to add new tracks to a song

### Usage

-->
<script lang="ts">
	import { TrackType, type Track } from '@shared/services/syncuprocks/musician/Types';
	import {
		createEmptyMarkerCueConfiguration,
		MARKER_CUE_TRACK_FORMAT
	} from '@shared/parsers/tracks/MarkerCueTrack';
	import {
		AUDIO_ACCEPT,
		AUDIO_MAX_BYTES,
		AUDIO_TRACK_FORMAT,
		scanAudioFile,
		type AudioUploadProgress
	} from '@shared/parsers/tracks/AudioTrack';

	interface Props {
		oncreate?: (
			track: Omit<Track, 'songId' | 'fileSetId' | 'id' | 'createdAtMsUtc'>,
			audioFile?: File,
			onProgress?: AudioUploadProgress
		) => Promise<boolean> | void;
		oncancel?: () => void;
		cueTrackUnavailable?: boolean;
		audioTrackUnavailable?: boolean;
	}

	const { oncreate, oncancel, cueTrackUnavailable = false, audioTrackUnavailable = false }: Props = $props();

	type TrackKind = 'lyrics' | 'audio' | 'cue';

	let trackKind = $state<TrackKind>('lyrics');
	let trackName = $state('Lyrics');
	let trackFormat = $state('Lyric');
	let errors = $state<Record<string, string>>({});
	let audioFile = $state<File | null>(null);
	let audioScan = $state<'idle' | 'scanning' | 'ok' | 'error'>('idle');
	let audioMessage = $state('');
	let busy = $state(false);
	let progressLabel = $state('');
	let progress = $state(0);

	// The kind is the real choice; the type (scope) follows from it and is never picked directly.
	const kindOptions: { value: TrackKind; label: string; icon: string; description: string }[] = [
		{ value: 'lyrics', label: 'Lyrics', icon: '📝', description: 'Lyric file or plain text, shown to that player' },
		{ value: 'audio', label: 'Audio', icon: '🔊', description: 'mp3, ogg or webm - the song clock everything syncs to' },
		{ value: 'cue', label: 'Cue', icon: '🎼', description: 'Shared markers every player sees' }
	];

	const typeForKind: Record<TrackKind, TrackType> = {
		lyrics: TrackType.Player,
		audio: TrackType.Sync,
		cue: TrackType.Global
	};

	const defaultNameForKind: Record<TrackKind, string> = {
		lyrics: 'Lyrics',
		audio: 'Audio',
		cue: 'Cue'
	};

	function kindUnavailable(kind: TrackKind): string | null {
		if (kind === 'cue' && cueTrackUnavailable)
			return 'A Cue track already exists for this song';
		if (kind === 'audio' && audioTrackUnavailable)
			return 'This song already has its audio/clock track';

		return null;
	}

	const regularFormatOptions = [
		{ value: 'Lyric', label: 'Lyric File', description: 'Contains timing and chord information', help: 'https://en.wikipedia.org/wiki/LRC_(file_format)' },
		{ value: 'Text', label: 'Plain Text', description: 'Static text without timing', help: ''}
	];
	const markerCueFormatOptions = [
		{ value: MARKER_CUE_TRACK_FORMAT, label: 'Marker/Cue list', description: 'Shared song-time section markers and seek targets', help: '' }
	];
	const audioFormatOption = {
		value: AUDIO_TRACK_FORMAT,
		label: 'Audio File',
		description: 'mp3, ogg or webm, up to 25 MB / 10 minutes. Converted to Opus on upload',
		help: ''
	};
	const formatOptions = $derived(
		trackKind === 'cue'
			? markerCueFormatOptions
			: trackKind === 'audio'
				? [audioFormatOption]
				: regularFormatOptions
	);

	function selectKind(kind: TrackKind) {
		if (kindUnavailable(kind)) return;

		errors = {};
		const previousDefault = defaultNameForKind[trackKind];
		trackKind = kind;
		trackFormat = formatOptions[0].value;

		if (kind === 'cue') {
			trackName = 'Cue';
		} else if (!trackName.trim() || trackName === previousDefault || trackName === 'Cue') {
			trackName = defaultNameForKind[kind];
		}
	}

	function validate(): boolean {
		errors = {};
		if (trackKind !== 'cue' && !trackName.trim()) {
			errors.name = 'Track name is required';
		}
		return Object.keys(errors).length === 0;
	}

	async function handleCreate() {
		if (!validate()) return;

		const unavailable = kindUnavailable(trackKind);
		if (unavailable) {
			errors = { type: unavailable };
			return;
		}

		if (trackFormat === AUDIO_TRACK_FORMAT && !audioFile) {
			errors = { audio: 'Choose an audio file to upload.' };
			return;
		}

		const newTrack: Omit<Track, 'songId' | 'fileSetId' | 'id' | 'createdAtMsUtc'> = {
			name: trackKind === 'cue' ? 'Cue' : trackName.trim(),
			type: typeForKind[trackKind],
			format: trackFormat,
			versionNumber: undefined,
			configuration: trackFormat === MARKER_CUE_TRACK_FORMAT
				? createEmptyMarkerCueConfiguration()
				: undefined
		};

		busy = true;
		progressLabel = '';
		progress = 0;
		try {
			const created = await oncreate?.(
				newTrack,
				trackFormat === AUDIO_TRACK_FORMAT ? audioFile ?? undefined : undefined,
				(label, percent) => {
					progressLabel = label;
					progress = percent;
				}
			);
			if (created === false && !errors.type)
				errors = { audio: 'The audio track could not be saved.' };
		} finally {
			busy = false;
		}
	}

	async function handleAudioSelected(event: Event) {
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0] ?? null;
		audioFile = file;
		audioScan = 'idle';
		audioMessage = '';

		if (!file) return;
		if (file.size > AUDIO_MAX_BYTES) {
			audioScan = 'error';
			audioMessage = `Audio files are limited to ${AUDIO_MAX_BYTES / (1024 * 1024)} MB.`;
			return;
		}

		audioScan = 'scanning';
		progressLabel = 'Checking file';
		progress = 0;

		const result = await scanAudioFile(file, (percent) => (progress = percent));
		if (!result.ok) {
			audioScan = 'error';
			audioMessage = result.error;
			return;
		}

		audioScan = 'ok';
		audioMessage = `Ready - ${Math.round(result.durationSeconds)}s`;
		progressLabel = '';
		progress = 0;
	}

	function handleCancel() {
		trackName = 'Lyrics';
		trackKind = 'lyrics';
		trackFormat = 'Lyric';
		errors = {};
		audioFile = null;
		audioScan = 'idle';
		audioMessage = '';
		oncancel?.();
	}
</script>

<!-- Close on mouse DOWN on the backdrop only: a click event fires on the common ancestor of
	     mousedown/mouseup, so pressing inside the dialog and releasing outside would otherwise
	     dispatch its click on the overlay and close the dialog. -->
<div
	class="modal-overlay"
	onmousedown={(e) => {
		if (e.target === e.currentTarget) handleCancel();
	}}
>
	<div class="modal-dialog">

		<div class="modal-content">
			<div class="modal-header">
				<h3>Add New Track</h3>
				<button class="btn-close" onclick={handleCancel} aria-label="Close">✕</button>
			</div>

			<!-- Track Name -->
			{#if trackKind !== 'cue'}
				<div class="form-group">
					<label for="track-name">Track Name <span class="required">*</span></label>
					<input
						id="track-name"
						type="text"
						value={trackName}
						placeholder="e.g., Lead Vocals, Main Guitar, Click Track"
						onchange={(e) => (trackName = (e.target as HTMLInputElement).value)}
						class:error={errors.name}
					/>
					{#if errors.name}
						<span class="error-message">{errors.name}</span>
					{/if}
				</div>
			{/if}

			<!-- Kind: what this track is for. The stored type (player/sync/global) follows from it. -->
			<div class="form-group">
				<label>Track kind <span class="required">*</span></label>
				<div class="type-selector">
					{#each kindOptions as option}
						{@const unavailable = kindUnavailable(option.value)}
						<label
							class="type-option"
							class:selected={trackKind === option.value}
							class:disabled={!!unavailable}
							title={unavailable ?? option.description}
						>
							<input
								type="radio"
								name="track-kind"
								value={option.value}
								checked={trackKind === option.value}
								disabled={!!unavailable}
								onchange={() => selectKind(option.value)}
							/>
							<span class="icon">{option.icon}</span>
							<span class="label">{option.label}</span>
							{#if unavailable}
								<span class="option-disabled-note">{unavailable}</span>
							{/if}
						</label>
					{/each}
				</div>
				{#if errors.type}
					<span class="error-message" role="alert">{errors.type}</span>
				{/if}
			</div>

			<!-- Track Format -->
			<div class="form-group">
				<label>Format <span class="required">*</span></label>
				<div class="format-selector">
					{#each formatOptions as option}
						<label class="format-option" class:selected={trackFormat === option.value}>
							<input
								type="radio"
								name="track-format"
								value={option.value}
								checked={trackFormat === option.value}
								onchange={() => (trackFormat = option.value)}
							/>
							<div class="option-content">
								<span class="option-label">{option.label}</span>
								<span class="option-description">{option.description}</span>
								{#if option.help}
									<a href={option.help} target="_blank" rel="noopener" class="option-help">Learn more</a>
								{/if}
							</div>
						</label>
					{/each}
				</div>
			</div>

			{#if trackFormat === AUDIO_TRACK_FORMAT}
				<div class="form-group">
					<label for="track-audio">Audio File <span class="required">*</span></label>
					<input
						id="track-audio"
						type="file"
						accept={AUDIO_ACCEPT}
						onchange={handleAudioSelected}
						disabled={busy || audioScan === 'scanning'}
					/>
					{#if audioMessage}
						<span class="audio-status" class:audio-error={audioScan === 'error'} role="status">
							{audioMessage}
						</span>
					{/if}
					{#if errors.audio}
						<span class="error-message" role="alert">{errors.audio}</span>
					{/if}
				</div>
			{/if}

			{#if progressLabel}
				<div class="upload-progress">
					<span>{progressLabel} - {progress}%</span>
					<progress max="100" value={progress}></progress>
				</div>
			{/if}

			<!-- Info -->
			<div class="info-box">
				<p>
					<strong>Note:</strong>
					The track format cannot be changed after creation. Choose carefully based on your content type.
				</p>
			</div>

			<div class="modal-footer">
				<button class="btn btn-secondary" onclick={handleCancel} disabled={busy}>Cancel</button>
				<button
					class="btn btn-primary"
					onclick={handleCreate}
					disabled={busy || audioScan === 'scanning'}
				>Create Track</button>
			</div>
		</div>
	</div>
</div>

<style>
	.audio-status {
		display: block;
		margin-top: 0.35rem;
		font-size: 0.85rem;
		color: var(--text-muted, #888);
	}

	.audio-error {
		color: var(--danger, #c0392b);
	}

	.upload-progress {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		font-size: 0.85rem;
	}

	.upload-progress progress {
		width: 100%;
	}

	.modal-overlay {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background-color: var(--ed-overlay);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1000;
	}

	.modal-dialog {
		background-color: var(--ed-bg);
		border-radius: 8px;
		box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
		max-width: 600px;
		width: 90%;
		max-height: 90vh;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
	}

	.modal-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 20px;
		border-bottom: 1px solid var(--ed-border-subtle);
		flex-shrink: 0;
	}

	.modal-header h3 {
		margin: 0;
		font-size: 18px;
		font-weight: 600;
	}

	.btn-close {
		background: none;
		border: none;
		font-size: 24px;
		cursor: pointer;
		padding: 0;
		width: 32px;
		height: 32px;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--ed-text-faint);
		transition: color 0.2s;
	}

	.btn-close:hover {
		color: var(--ed-text);
	}

	.modal-content {
		padding: 20px;
		flex: 1;
		overflow-y: auto;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.form-group {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.form-group label {
		font-size: 14px;
		font-weight: 600;
		color: var(--ed-text);
	}

	.required {
		color: var(--ed-danger);
	}

	input[type='text'] {
		padding: 8px 12px;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		font-size: 14px;
	}

	input[type='text']:focus {
		outline: none;
		border-color: var(--ed-accent);
		box-shadow: 0 0 0 3px var(--ed-accent-soft);
	}

	input[type='text'].error {
		border-color: var(--ed-danger);
		background-color: var(--ed-danger-bg);
	}

	.error-message {
		font-size: 12px;
		color: var(--ed-danger);
	}

	.type-selector {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
		gap: 8px;
	}

	.type-option {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-direction: column;
		gap: 8px;
		padding: 12px;
		border: 2px solid var(--ed-border-subtle);
		border-radius: 6px;
		cursor: pointer;
		transition: all 0.2s;
	}

	.type-option:hover {
		border-color: var(--ed-accent);
		background-color: var(--ed-accent-softer);
	}

	.type-option.disabled,
	.type-option.disabled:hover {
		border-color: var(--ed-border-subtle);
		background-color: var(--ed-bg-sunken);
		cursor: not-allowed;
		opacity: 0.6;
	}

	.type-option.selected {
		border-color: var(--ed-accent);
		background-color: var(--ed-accent-soft);
	}

	.type-option input {
		display: none;
	}

	.type-option .icon {
		font-size: 24px;
	}

	.type-option .label {
		font-size: 12px;
		font-weight: 500;
		text-align: center;
	}

	.option-disabled-note {
		color: var(--ed-danger);
		font-size: 10px;
		text-align: center;
	}

	.format-selector {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.format-option {
		display: flex;
		align-items: flex-start;
		flex-direction: row;
		gap: 12px;
		padding: 12px;
		border: 2px solid var(--ed-border-subtle);
		border-radius: 6px;
		cursor: pointer;
		transition: all 0.2s;
	}

	.format-option:hover {
		border-color: var(--ed-accent);
		background-color: var(--ed-accent-softer);
	}

	.format-option.selected {
		border-color: var(--ed-accent);
		background-color: var(--ed-accent-soft);
	}

	.format-option input {
		margin-top: 2px;
		cursor: pointer;
	}

	.option-content {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.option-label {
		font-size: 14px;
		font-weight: 500;
	}

	.option-description {
		font-size: 12px;
		color: var(--ed-text-muted);
	}

	.info-box {
		background-color: var(--ed-accent-soft);
		border: 1px solid var(--ed-accent);
		border-radius: 4px;
		padding: 12px;
	}

	.info-box p {
		margin: 0;
		font-size: 13px;
		color: var(--ed-accent-hover);
	}

	.modal-footer {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
		padding: 16px 20px;
		border-top: 1px solid var(--ed-border-subtle);
		flex-shrink: 0;
		background-color: var(--ed-bg-alt);
	}

	.btn {
		padding: 8px 16px;
		border-radius: 4px;
		font-size: 14px;
		cursor: pointer;
		font-weight: 500;
		border: none;
		transition: all 0.2s;
	}

	.btn-primary {
		background-color: var(--ed-accent);
		color: var(--ed-on-color);
	}

	.btn-primary:hover {
		background-color: var(--ed-accent-hover);
	}

	.btn-secondary {
		background-color: var(--ed-bg-sunken);
		color: var(--ed-text);
	}

	.btn-secondary:hover {
		background-color: var(--ed-border);
	}
</style>
