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

	interface Props {
		oncreate?: (track: Omit<Track, 'songId' | 'fileSetId' | 'id' | 'createdAtMsUtc'>) => void;
		oncancel?: () => void;
		cueTrackUnavailable?: boolean;
	}

	const { oncreate, oncancel, cueTrackUnavailable = false }: Props = $props();

	let trackName = $state('Track');
	let trackType = $state<TrackType>(TrackType.Guitar);
	let trackFormat = $state('Lyric');
	let errors = $state<Record<string, string>>({});

	const typeOptions: { value: TrackType; label: string; icon: string }[] = [
		{ value: TrackType.Guitar, label: 'Guitar', icon: '🎸' },
		{ value: TrackType.Vocals, label: 'Vocals', icon: '🎤' },
		{ value: TrackType.RhythmGuitar, label: 'Rhythm Guitar', icon: '🎸' },
		{ value: TrackType.Global, label: 'All players', icon: '🎼' }
	];

	const regularFormatOptions = [
		{ value: 'Lyric', label: 'Lyric File', description: 'Contains timing and chord information', help: 'https://en.wikipedia.org/wiki/LRC_(file_format)' },
		{ value: 'Text', label: 'Plain Text', description: 'Static text without timing', help: ''}
	];
	const markerCueFormatOptions = [
		{ value: MARKER_CUE_TRACK_FORMAT, label: 'Marker/Cue list', description: 'Shared song-time section markers and seek targets', help: '' }
	];
	const formatOptions = $derived(
		trackType === TrackType.Global ? markerCueFormatOptions : regularFormatOptions
	);

	function validate(): boolean {
		errors = {};
		if (!trackName.trim()) {
			errors.name = 'Track name is required';
		}
		return Object.keys(errors).length === 0;
	}

	function handleCreate() {
		if (!validate()) return;

		if (cueTrackUnavailable && trackFormat === MARKER_CUE_TRACK_FORMAT) {
			errors = { type: 'A Cue track already exists or is being created for this song.' };
			return;
		}

		const newTrack: Omit<Track, 'songId' | 'fileSetId' | 'id' | 'createdAtMsUtc'> = {
			name: trackName.trim(),
			type: trackType,
			format: trackFormat,
			versionNumber: undefined,
			configuration: trackFormat === MARKER_CUE_TRACK_FORMAT
				? createEmptyMarkerCueConfiguration()
				: undefined
		};

		oncreate?.(newTrack);
	}

	function handleCancel() {
		trackName = '';
		trackType = TrackType.Guitar;
		trackFormat = 'Lyric';
		errors = {};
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

			<!-- Track Type -->
			<div class="form-group">
				<label>Track Type <span class="required">*</span></label>
				<div class="type-selector">
					{#each typeOptions as option}
						<label
							class="type-option"
							class:selected={trackType === option.value}
							class:disabled={cueTrackUnavailable && option.value === TrackType.Global}
							title={cueTrackUnavailable && option.value === TrackType.Global
								? 'A Cue track already exists or is being created for this song.'
								: undefined}
						>
							<input
								type="radio"
								name="track-type"
								value={option.value}
								checked={trackType === option.value}
								disabled={cueTrackUnavailable && option.value === TrackType.Global}
								onchange={() => {
									trackType = option.value;
									trackFormat = option.value === TrackType.Global ? MARKER_CUE_TRACK_FORMAT : 'Lyric';
								}}
							/>
							<span class="icon">{option.icon}</span>
							<span class="label">{option.label}</span>
							{#if cueTrackUnavailable && option.value === TrackType.Global}
								<span class="option-disabled-note">Cue track exists or is being created</span>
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

			<!-- Info -->
			<div class="info-box">
				<p>
					<strong>Note:</strong>
					The track format cannot be changed after creation. Choose carefully based on your content type.
				</p>
			</div>

			<div class="modal-footer">
				<button class="btn btn-secondary" onclick={handleCancel}>Cancel</button>
				<button class="btn btn-primary" onclick={handleCreate}>Create Track</button>
			</div>
		</div>
	</div>
</div>

<style>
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
