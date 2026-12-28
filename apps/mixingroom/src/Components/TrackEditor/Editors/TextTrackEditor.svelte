<script lang="ts">
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import { createTrack, deleteTrack, uploadFilesetData } from '@shared/services/syncuprocks/musician/Api';
	import { formatCodePoint, formatLyricCharacter, sanitizeLyrics, validateLyricLimits, validateLyrics } from '@shared/parsers/lyrics/LyricSanitizer';
	import { fromPlainText } from '@shared/parsers/lyrics/LyricEdit';
	import { serializeLyrics } from '@shared/parsers/lyrics/LrcWriter';
	import { validateLyricEditorText } from '@shared/parsers/lyrics/LyricEditorValidation';
	import { toast } from '@shared/ui/stores/Toasts.svelte';
	import TrackMetadata from '@/Components/TrackEditor/TrackMetadata.svelte';
	import { trackContentCache } from '@/Stores/TrackContentCache.svelte';
	import { untrack } from 'svelte';

	interface Props {
		track: Track;
		onchange?: (track: Track, fields: [string]) => void;
		oncreated?: (track: Track) => void;
		songDurationMilliseconds?: number;
		converting?: boolean;
		canConvert?: boolean;
	}

	let { 
		track=$bindable(), 
		onchange,
		oncreated,
		songDurationMilliseconds = 0,
		converting = $bindable(false),
		canConvert = $bindable(false)
	}: Props = $props();

	let config = $derived(track.configuration ? JSON.parse(track.configuration) : {});
	let textContent = $state('');
	const displayFormat = $derived(
		track.format ? track.format.charAt(0).toUpperCase() + track.format.slice(1) : '—'
	);
	let isLoading = $state(false);
	let error = $state<string | null>(null);
	let convertError = $state<string | null>(null);

	$effect(() => {
		canConvert = textContent.trim().length > 0;
	});

	export function isStateValid(): [isValid: boolean, errorMessage: string] {
		const data = textContent.trim();
		if (data === '') {
			return [false, 'Content cannot be empty'];
		}

		// Same numbers the API enforces (LyricSanitizer.MaxCharacters / MaxBytes / MaxLines /
		// MaxLineLength), so a file that validates here can never be rejected on upload.
		console.log(`TextTrackEditor: Validating content, type=${track.type} format=${track.format}`);

		if (isLyricTrack(track)) {
			// Only letters, numbers, spaces and LRC punctuation may be stored - stops script injection
			const sanitized = sanitizeLyrics(data);
			if (sanitized.strippedCharacters > 0) {
				const invalid = sanitized.firstInvalid;
				if (invalid) {
					const charLabel = formatLyricCharacter(invalid.char);
					console.error(
						`TextTrackEditor: Lyrics contain an unsupported character '${charLabel}' (${formatCodePoint(invalid.codePoint)}) at line ${invalid.line}, column ${invalid.column}; ${sanitized.strippedCharacters} character(s) would be stripped.`
					);

					return [
						false,
						`Unsupported character '${charLabel}' (${formatCodePoint(invalid.codePoint)}) at line ${invalid.line}, column ${invalid.column}. Only letters, numbers, spaces and LRC punctuation ([ ] { } , : . ! ? @ # ( ) - + & ' ~ " *) are allowed.`
					];
				}

				console.error(
					`TextTrackEditor: Lyrics contain ${sanitized.strippedCharacters} unsupported character(s).`
				);

				return [
					false,
					`Lyrics contain ${sanitized.strippedCharacters} unsupported character(s). Only letters, numbers, spaces and LRC punctuation ([ ] { } , : . ! ? @ # ( ) - + & ' ~ " *) are allowed.`
				];
			}

			// Curly quotes, unicode spaces and zero-width characters are cleaned, not rejected.
			if (sanitized.normalizedCharacters > 0) {
				console.info(
					`TextTrackEditor: Normalised ${sanitized.normalizedCharacters} character(s) (typographic quotes/dashes, unicode spaces, invisible characters) to plain text.`
				);
			}

			// Structural check with the same grammar the parser uses - a file that
			// saves is a file that plays. (The old rule here was a no-op: it only
			// failed when *every* line lacked a bracket, which real LRC never does.)
			const validated = validateLyrics(data);

			// Limits are checked on the sanitized text - blank lines are dropped before they
			// can count against the line budget.
			const limitError = validated.limitError;
			if (limitError) {
				console.error(`TextTrackEditor: ${limitError}`);
				return [false, limitError];
			}

			const structural = validated.error;
			if (structural) {
				console.error(
					`TextTrackEditor: ${structural.message} at line ${structural.line}, column ${structural.column}.`
				);

				return [false, `${structural.message} (line ${structural.line}, column ${structural.column})`];
			}

			for (const issue of validated.issues) {
				console.warn(`TextTrackEditor: Lyric warning at line ${issue.line}: ${issue.message}`);
			}
		} else if (track.format.toUpperCase() === 'TEXT') {
			// Plain text may contain anything, but it still travels through the same upload
			// endpoint, so the size limits apply or the save would 413.
			const limitError = validateLyricLimits(data);
			if (limitError) {
				console.error(`TextTrackEditor: ${limitError}`);
				return [false, limitError];
			}
		}

		return [true, 'Valid'];
	}

	function isLyricTrack(value: Track): boolean {
		return value.format?.toUpperCase() === 'LYRIC';
	}

	export async function save() {
		console.log('TextTrackEditor::save Saving track:', track.id, track.fileSetId);

		isLoading = true;
		error = null;

		try {
			// Defence in depth: never upload lyric content that the sanitizer would change
			const content = isLyricTrack(track) ? sanitizeLyrics(textContent).text : textContent;

			// ...and never upload something the API will reject with 400/413: the same limits
			// are checked here, so the failure is reported in the editor instead of on the wire.
			const limitError = validateLyricLimits(content);
			if (limitError) {
				error = limitError;
				console.error(`TextTrackEditor::save Refusing to upload: ${limitError}`);
				toast.error(`Could not save lyrics for "${track.name}"`, limitError);
				return false;
			}

			const result = await uploadFilesetData(track, new Blob([content], { type: 'text/plain' }));

			if (result.ok) {
				track.fileSetId = result.value.filesetId;
				track.versionNumber = result.value.versionNumber;
				trackContentCache.invalidate(track);
				console.log('TextTrackEditor::save File data uploaded successfully, updated fileset:', track.fileSetId, 'version:', track.versionNumber);
				return true;
			}

			error = `Failed to upload file: ${result.error.message}`;
			console.error('TextTrackEditor::save Upload rejected:', error);
			toast.error(`Could not save lyrics for "${track.name}"`, error);
			return false;
		} catch (err) {
			error = `Error uploading file data: ${err instanceof Error ? err.message : 'Unknown error'}`;
			console.error('TextTrackEditor::save Upload failed:', error);
			toast.error(`Could not save lyrics for "${track.name}"`, error);
			return false;
		} finally {
			isLoading = false;
		}
	}

	// Load file data if fileSetId is available
	async function loadFileData(track: Track) {
		if (!track.fileSetId) {
			// If no fileSetId, just work with configuration
			return;
		}

		isLoading = true;
		error = null;

		try {
			const result = await trackContentCache.getText(track);

			if (result.ok) {
				textContent = result.value;
			} else {
				error = `Failed to load file: ${result.error.message}`;
			}
		} catch (err) {
			error = `Error loading file data: ${err instanceof Error ? err.message : 'Unknown error'}`;
		} finally {
			isLoading = false;
		}
	}

	$effect(() => {
		// Narrow the dependency: Only track the things that REQUIRE a refetch.
		// We don't care if the track name or order changed.
		const fileId = track.fileSetId;
		const version = track.versionNumber;

		console.log(`TrackEditor:Track configuration changed, updating local state trackId=${track.id}, filesetId=${track.fileSetId}`);
		
		// ...but wrap the function call in untrack so 
		// internal state changes (like 'loading = true') don't re-trigger it.
		untrack(() => {
			if (fileId) {
            	console.log('Loading file data for:', fileId, version);
            	loadFileData(track);
        	} else {
				console.warn('No fileSetId for track, skipping file load');
				textContent = '';
			}		
		});
	});

	function handleInput(e: Event & { currentTarget: HTMLTextAreaElement }) {
		const val = e.currentTarget.value;
		console.log('Text content changed: ', val.length);
		textContent = val;
		convertError = null;
		onchange?.(track, ['text']);
	}

	function updateConfig() {
		// const newConfig = {
		// 	content: textContent,
		// 	followPlayhead
		// };
		// onchange?.({
		// 	...track,
		// 	configuration: JSON.stringify(newConfig)
		// });
	}

	function handleRetry() {
	}

	export async function convertToTimedLyric() {
		if (converting) return;

		const source = sanitizeLyrics(textContent).text.trim();
		if (!source) {
			convertError = 'Content cannot be empty';
			return;
		}

		converting = true;
		convertError = null;

		try {
			const lyric = fromPlainText(source, songDurationMilliseconds);
			const serialized = serializeLyrics(lyric);
			const validation = validateLyricEditorText(serialized);
			if (!validation.valid) {
				convertError = validation.error;
				toast.error(`Could not convert "${track.name}"`, validation.error);
				return;
			}

			const request = {
				songId: track.songId,
				name: `${track.name} (timed)`,
				type: track.type,
				format: 'Lyric',
				createdAtMsUtc: Date.now()
			};
			const created = await createTrack(request);
			if (!created.ok) {
				convertError = created.error.message;
				toast.error(`Could not convert "${track.name}"`, convertError);
				return;
			}

			const newTrack: Track = { ...request, id: created.value.id, name: created.value.name };
			const blob = new Blob([validation.sanitizedText], { type: 'text/plain' });
			const upload = await uploadFilesetData(newTrack, blob, { fileName: `${newTrack.name}.lrc` });

			if (!upload.ok) {
				await deleteTrack(newTrack.songId, newTrack.id);
				convertError = upload.error.message;
				toast.error(`Could not convert "${track.name}"`, convertError);
				return;
			}

			newTrack.fileSetId = upload.value.filesetId;
			newTrack.versionNumber = upload.value.versionNumber;
			newTrack.fileSizeBytes = blob.size;
			oncreated?.(newTrack);
			toast.success(`Created timed lyric track "${newTrack.name}"`);
		} catch (err) {
			convertError = err instanceof Error ? err.message : 'Could not convert this track.';
			toast.error(`Could not convert "${track.name}"`, convertError);
		} finally {
			converting = false;
		}
	}

</script>

<div class="text-editor">
	{#if isLoading}
		<div class="loading-state">
			<div class="spinner"></div>
			<p>Loading track file data...</p>
		</div>
	{:else if error}
		<div class="error-state">
			<p class="error-message">⚠️ {error}</p>
			<button class="retry-btn" onclick={handleRetry}>Retry</button>
		</div>
	{:else}
		{#if convertError}
			<p class="convert-error" role="alert">{convertError}</p>
		{/if}

		<div class="editor-section">
			<h4>{track.format === 'lyric' ? 'Lyrics' : 'Tablature'}</h4> <!-- TODO: Add RealTime Validation display-->

			<div class="form-group">
				<label for="text-area">Content</label>
				<textarea
					id="text-area"
					class="text-input"
					value={textContent}
					oninput={handleInput}
					placeholder={track.format === 'lyric'
						? 'Enter lyrics here...\n\n[Verse 1]\nLine 1\nLine 2\n\n[Chorus]\nChorus line'
						: 'Enter tablature here...\n\ne|--0--2--3--|\nB|--3--1--0--|\nG|--0--0--0--|\n...'}
				></textarea>
				
			</div>

			<div class="editor-options">
				<!-- Future options like "Follow Playhead" can go here -->
			</div>
		</div>

		<div class="editor-section">
			<h4>Metadata</h4>
			<TrackMetadata {track} formatLabel={displayFormat} />
		</div>
	{/if}
</div>

<style>
	.text-editor {
		display: flex;
		flex-direction: column;
		gap: 24px;
		height: 100%;
		min-height: 0;
		overflow: hidden;
	}

	.editor-section {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.editor-section:first-child {
		flex: 1;
		min-height: 0;
	}

	.editor-section:last-child {
		flex-shrink: 0;
	}

	.editor-section h4 {
		margin: 0;
		font-size: 14px;
		font-weight: 600;
		color: var(--ed-text);
		text-transform: uppercase;
		letter-spacing: 0.5px;
	}

	.form-group {
		display: flex;
		flex-direction: column;
		gap: 8px;
		flex: 1;
		min-height: 0;
	}

	.form-group label {
		font-size: 13px;
		font-weight: 500;
		color: var(--ed-text);
	}

	.text-input {
		flex: 1;
		min-height: 0;
		padding: 12px;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		font-family: 'Courier New', 'Monaco', monospace;
		font-size: 13px;
		line-height: 1.5;
		background-color: var(--ed-bg-alt);
		color: var(--ed-text);
		overflow-y: auto;
		resize: none;
	}

	.text-input:focus {
		outline: none;
		border-color: var(--ed-accent);
		background-color: var(--ed-bg);
		box-shadow: 0 0 0 3px var(--ed-accent-soft);
	}

	.editor-options {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.convert-error {
		color: var(--ed-danger);
		font-size: 12px;
	}

	.checkbox-label {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
		cursor: pointer;
	}

	.checkbox-label input {
		cursor: pointer;
	}

	.loading-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 16px;
		padding: 40px 20px;
		color: var(--ed-text-muted);
	}

	.spinner {
		width: 40px;
		height: 40px;
		border: 3px solid var(--ed-border);
		border-top-color: var(--ed-accent);
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	.error-state {
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding: 20px;
		background-color: var(--ed-warning-bg);
		border: 1px solid var(--ed-warning);
		border-radius: 4px;
	}

	.error-message {
		margin: 0;
		color: var(--ed-warning-strong);
		font-size: 14px;
	}

	.retry-btn {
		align-self: flex-start;
		padding: 8px 16px;
		background-color: var(--ed-warning);
		color: var(--ed-text);
		border: 1px solid var(--ed-warning-strong);
		border-radius: 4px;
		font-size: 14px;
		font-weight: 500;
		cursor: pointer;
		transition: all 0.2s;
	}

	.retry-btn:hover {
		background-color: var(--ed-warning-strong);
	}
</style>
