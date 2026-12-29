<script lang="ts">
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import { createTrack, deleteTrack, uploadFilesetData } from '@shared/services/syncuprocks/musician/Api';
	import { formatCodePoint, formatLyricCharacter, sanitizeLyrics, validateLyricLimits, validateLyrics } from '@shared/parsers/lyrics/LyricSanitizer';
	import { fromPlainText } from '@shared/parsers/lyrics/LyricEdit';
	import { serializeLyrics } from '@shared/parsers/lyrics/LrcWriter';
	import { validateLyricEditorText } from '@shared/parsers/lyrics/LyricEditorValidation';
	import { toast } from '@shared/ui/stores/Toasts.svelte';
	import { formatPosition } from '@shared/display/CueTime';
	import type { CueMarker, MarkerCueTrack } from '@shared/parsers/tracks/MarkerCueTrack';
	import {
		DEFAULT_DISPLAY_ROWS,
		MAX_CUE_PREROLL_MS,
		MAX_DISPLAY_ROWS,
		readCueLines,
		readCuePrerollMs,
		readDisplayRows,
		readTextTrackConfiguration,
		type TextTrackConfig
	} from '@shared/parsers/tracks/TextTrack';
	import TrackMetadata from '@/Components/TrackEditor/TrackMetadata.svelte';
	import { trackContentCache } from '@/Stores/TrackContentCache.svelte';
	import { songPlayback } from '@/Stores/SongPlayback.svelte';
	import { untrack } from 'svelte';

	interface Props {
		track: Track;
		onchange?: (track: Track, fields: [string]) => void;
		oncreated?: (track: Track) => void;
		songDurationMilliseconds?: number;
		converting?: boolean;
		canConvert?: boolean;
		onsavetrack?: (track: Track) => Promise<boolean>;
		cueTrack?: MarkerCueTrack;
	}

	let { 
		track=$bindable(), 
		onchange,
		oncreated,
		songDurationMilliseconds = 0,
		converting = $bindable(false),
		canConvert = $bindable(false),
		onsavetrack,
		cueTrack
	}: Props = $props();

	let textContent = $state('');
	let textArea = $state<HTMLTextAreaElement | null>(null);
	let lineNumberGutter = $state<HTMLDivElement | null>(null);
	let contentDirty = $state(false);
	let configDirty = $state(false);
	let lastTrackId = $state<number | null>(null);
	let draggedCueId = $state<string | null>(null);
	let dragOverLine = $state<number | null>(null);

	const config = $derived(readTextTrackConfiguration(track.configuration));
	const cueLines = $derived(readCueLines(config));
	const cuePrerollMs = $derived(readCuePrerollMs(config));
	const displayRows = $derived(readDisplayRows(config));
	const cueMarkers = $derived([...(cueTrack?.markers ?? [])].sort((a, b) => a.timeMs - b.timeMs));
	const lineCount = $derived(textContent === '' ? 0 : textContent.split(/\r?\n/u).length);
	const lineNumbers = $derived(Array.from({ length: Math.max(lineCount, 1) }, (_, index) => index + 1));
	const lineCueColors = $derived.by(() => {
		const colorsByLine = new Map<number, string[]>();
		for (const cue of cueMarkers) {
			const line = cueLines[cue.id];
			if (!line || line < 1 || line > lineCount) continue;

			const colors = colorsByLine.get(line) ?? [];
			colors.push(cue.color);
			colorsByLine.set(line, colors);
		}
		return colorsByLine;
	});
	const currentCueId = $derived.by(() => {
		let current: CueMarker | undefined;
		for (const marker of cueMarkers) {
			if (marker.timeMs > songPlayback.positionMs) break;
			current = marker;
		}
		return current?.id ?? null;
	});
	const displayFormat = $derived(
		track.format ? track.format.charAt(0).toUpperCase() + track.format.slice(1) : '—'
	);
	let isLoading = $state(false);
	let error = $state<string | null>(null);
	let convertError = $state<string | null>(null);

	$effect(() => {
		canConvert = textContent.trim().length > 0;
	});

	$effect(() => {
		if (track.id === lastTrackId) return;
		lastTrackId = track.id;
		contentDirty = false;
		configDirty = false;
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

	function scrollToLine(lineNumber: number) {
		const area = textArea;
		if (!area) return;

		const lines = textContent.split(/\r?\n/u);
		if (lineNumber < 1 || lineNumber > lines.length) return;

		let offset = 0;
		for (let index = 0; index < lineNumber - 1; index += 1) offset += lines[index].length + 1;

		area.focus({ preventScroll: true });
		area.setSelectionRange(offset, offset);
		requestAnimationFrame(syncScrollPositions);
	}

	function syncScrollPositions() {
		if (textArea && lineNumberGutter) lineNumberGutter.scrollTop = textArea.scrollTop;
	}

	function hexLuminance(color: string): number {
		const value = color.replace('#', '');
		if (value.length !== 6) return 0;

		const red = Number.parseInt(value.slice(0, 2), 16) / 255;
		const green = Number.parseInt(value.slice(2, 4), 16) / 255;
		const blue = Number.parseInt(value.slice(4, 6), 16) / 255;
		return red * 0.299 + green * 0.587 + blue * 0.114;
	}

	function cueTextColorFor(colors: string[]): string {
		if (colors.length === 0) return 'var(--ed-text-faint)';
		const average = colors.reduce((sum, color) => sum + hexLuminance(color), 0) / colors.length;
		return average > 0.58 ? '#111820' : '#ffffff';
	}

	function lineBackground(colors: string[]): string {
		if (colors.length === 0) return '';
		if (colors.length === 1) return colors[0];

		const step = 100 / colors.length;
		const stops = colors
			.map((color, index) => `${color} ${index * step}% ${(index + 1) * step}%`)
			.join(', ');
		return `linear-gradient(135deg, ${stops})`;
	}

	function jumpToCue(cue: CueMarker) {
		songPlayback.seek(cue.timeMs);
		const lineNumber = cueLines[cue.id];
		if (lineNumber) scrollToLine(lineNumber);
	}

	function startCueDrag(event: DragEvent, cueId: string) {
		draggedCueId = cueId;
		if (event.dataTransfer) {
			event.dataTransfer.effectAllowed = 'link';
			event.dataTransfer.setData('text/plain', cueId);
		}
	}

	function endCueDrag() {
		draggedCueId = null;
		dragOverLine = null;
	}

	function handleLineDragOver(event: DragEvent, line: number) {
		event.preventDefault();
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'link';
		dragOverLine = line;
	}

	function handleLineDragLeave(event: DragEvent, line: number) {
		const target = event.currentTarget as HTMLElement | null;
		if (target?.contains(event.relatedTarget as Node | null)) return;
		if (dragOverLine === line) dragOverLine = null;
	}

	function handleLineDrop(event: DragEvent, line: number) {
		event.preventDefault();
		const cueId = event.dataTransfer?.getData('text/plain') || draggedCueId;
		if (cueId) setCueLine(cueId, String(line));
		endCueDrag();
	}

	function persistConfig(next: TextTrackConfig) {
		const nextConfiguration = JSON.stringify(next);
		if (nextConfiguration === track.configuration) return;

		track.configuration = nextConfiguration;
		configDirty = true;
		convertError = null;
		onchange?.(track, ['configuration']);
	}

	function setCueLine(cueId: string, raw: string) {
		const lineNumber = Number.parseInt(raw, 10);
		const nextLines = { ...cueLines };
		if (Number.isInteger(lineNumber) && lineNumber >= 1) nextLines[cueId] = lineNumber;
		else delete nextLines[cueId];

		persistConfig({ ...config, cueLines: nextLines });
	}

	function prerollSeconds(cueId: string): string {
		return ((cuePrerollMs[cueId] ?? 0) / 1000).toFixed(1);
	}

	function setCuePreroll(cueId: string, raw: string) {
		const seconds = Number.parseFloat(raw);
		const clamped = Number.isFinite(seconds)
			? Math.min(MAX_CUE_PREROLL_MS / 1000, Math.max(0, Math.round(seconds * 10) / 10))
			: 0;
		const nextPrerolls = { ...cuePrerollMs };
		if (clamped > 0) nextPrerolls[cueId] = Math.round(clamped * 1000);
		else delete nextPrerolls[cueId];

		persistConfig({ ...config, cuePrerollMs: nextPrerolls });
	}

	function setDisplayRows(raw: string) {
		const rows = Number.parseInt(raw, 10);
		const clamped = Number.isInteger(rows)
			? Math.min(MAX_DISPLAY_ROWS, Math.max(1, rows))
			: DEFAULT_DISPLAY_ROWS;

		persistConfig({ ...config, displayRows: clamped });
	}

	export async function save() {
		console.log('TextTrackEditor::save Saving track:', track.id, track.fileSetId);

		isLoading = true;
		error = null;

		try {
			if (contentDirty) {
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

				if (!result.ok) {
					error = `Failed to upload file: ${result.error.message}`;
					console.error('TextTrackEditor::save Upload rejected:', error);
					toast.error(`Could not save lyrics for "${track.name}"`, error);
					return false;
				}

				track.fileSetId = result.value.filesetId;
				track.versionNumber = result.value.versionNumber;
				track.fileSizeBytes = new Blob([content]).size;
				trackContentCache.invalidate(track);
				contentDirty = false;
				console.log('TextTrackEditor::save File data uploaded successfully, updated fileset:', track.fileSetId, 'version:', track.versionNumber);
			}

			if (configDirty) {
				if (!onsavetrack) {
					convertError = 'This editor cannot persist cue links.';
					toast.error(`Could not save cue links for "${track.name}"`, convertError);
					return false;
				}

				const saved = await onsavetrack(track);
				if (!saved) {
					convertError = 'The cue links were not saved.';
					toast.error(`Could not save cue links for "${track.name}"`, convertError);
					return false;
				}

				configDirty = false;
			}

			return true;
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
				contentDirty = false;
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
				contentDirty = false;
			}		
		});
	});

	function handleInput(e: Event & { currentTarget: HTMLTextAreaElement }) {
		const val = e.currentTarget.value;
		console.log('Text content changed: ', val.length);
		textContent = val;
		contentDirty = true;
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
			<h4>{track.format?.toUpperCase() === 'TAB' ? 'Tablature' : 'Plain Text'}</h4> <!-- TODO: Add RealTime Validation display-->

			<div class="form-group">
				<div class="workspace-header">
					<span class="workspace-label cue-label">
						Cues
						<span class="cue-position">{formatPosition(songPlayback.positionMs)}</span>
					</span>
					<label class="workspace-label" for="text-area">Content</label>
				</div>

				<div class="text-workspace">
					<aside class="cue-rail" aria-label="Lyric cues">
						<div class="cue-header">
							<span></span>
							<span>Name</span>
							<span class="cue-header-preroll">Preroll (secs)</span>
							<span></span>
						</div>
						<div class="cue-list">
							{#if cueMarkers.length === 0}
								<p class="cue-empty">
									Add section cues on the timeline above, then drag each cue onto a lyric line.
								</p>
							{:else}
								{#each cueMarkers as cue (cue.id)}
									<div class={currentCueId === cue.id ? 'cue-item active' : 'cue-item'}>
										<span class="cue-color" style:background={cue.color}></span>

										<button
											type="button"
											class="cue-jump"
											title={`Seek to ${cue.name}`}
											onclick={() => jumpToCue(cue)}
										>
											<span class="cue-time">{formatPosition(cue.timeMs)}</span>
											<span class="cue-name">{cue.name}</span>
										</button>

										<input
											class="cue-preroll"
											type="text"
											inputmode="decimal"
											maxlength="4"
											value={prerollSeconds(cue.id)}
											title={`Scroll this line up to ${MAX_CUE_PREROLL_MS / 1000} seconds before the cue`}
											aria-label={`Preroll seconds before ${cue.name}`}
											onchange={(event) => setCuePreroll(cue.id, event.currentTarget.value)}
										/>

										<button
											type="button"
											class={`cue-connector${cueLines[cue.id] ? ' connected' : ''}`}
											draggable="true"
											title="Drag onto a line number to link"
											aria-label={`Drag ${cue.name} onto a line number`}
											style:color={cueLines[cue.id] ? cue.color : 'var(--ed-text-faint)'}
											ondragstart={(event) => startCueDrag(event, cue.id)}
											ondragend={endCueDrag}
										></button>
									</div>
								{/each}
							{/if}
						</div>
					</aside>

					<div class="text-pane">
						<div class="line-gutter" bind:this={lineNumberGutter}>
							{#each lineNumbers as number}
								<span
									class={dragOverLine === number ? 'line-row drop-target' : 'line-row'}
									ondragover={(event) => handleLineDragOver(event, number)}
									ondragleave={(event) => handleLineDragLeave(event, number)}
									ondrop={(event) => handleLineDrop(event, number)}
								>
									<span class="line-connector" aria-hidden="true"></span>
									<span
										class="line-number"
										style:background={lineBackground(lineCueColors.get(number) ?? [])}
										style:color={cueTextColorFor(lineCueColors.get(number) ?? [])}
									>{number}</span>
								</span>
							{/each}
						</div>

						<textarea
							bind:this={textArea}
							id="text-area"
							class="text-input"
							wrap="off"
							value={textContent}
							oninput={handleInput}
							onscroll={syncScrollPositions}
							placeholder={track.format?.toUpperCase() === 'TAB'
								? 'Enter tablature here...\n\ne|--0--2--3--|\nB|--3--1--0--|\nG|--0--0--0--|\n...'
								: 'Enter plain text here...\n\n[Verse 1]\nLine 1\nLine 2\n\n[Chorus]\nChorus line'}
						></textarea>
					</div>
				</div>
			</div>

			<div class="editor-options">
				<label class="display-rows" title="How many text lines the jam view shows for this track">
					<span>Jam display rows</span>
					<input
						type="text"
						inputmode="numeric"
						maxlength="2"
						value={displayRows}
						onchange={(event) => setDisplayRows(event.currentTarget.value)}
					/>
				</label>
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

	.workspace-header {
		display: flex;
		align-items: baseline;
		gap: 8px;
	}

	.workspace-label {
		font-size: 13px;
		font-weight: 500;
		color: var(--ed-text);
	}

	.cue-label {
		display: flex;
		flex: 0 0 180px;
		align-items: baseline;
		justify-content: space-between;
		gap: 6px;
		color: var(--ed-text-faint);
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.cue-position {
		font-variant-numeric: tabular-nums;
		font-weight: 500;
		letter-spacing: 0;
		text-transform: none;
	}

	.text-workspace {
		display: flex;
		flex: 1;
		gap: 8px;
		min-height: 0;
	}

	.text-pane {
		display: flex;
		flex: 1;
		min-width: 0;
		min-height: 0;
	}

	.cue-rail {
		display: flex;
		flex: 0 0 210px;
		flex-direction: column;
		min-height: 0;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		background: var(--ed-bg-alt);
		overflow: hidden;
	}

	.cue-header {
		display: grid;
		grid-template-columns: 3px minmax(0, 1fr) 60px 20px;
		align-items: center;
		gap: 3px;
		padding: 4px 6px 3px;
		border-bottom: 1px solid var(--ed-border-subtle);
		color: var(--ed-text-faint);
		font-size: 9px;
	}

	.cue-header-preroll {
		text-align: right;
		white-space: nowrap;
	}

	.cue-list {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding: 4px;
	}

	.cue-item {
		display: grid;
		grid-template-columns: 3px minmax(0, 1fr) 60px 20px;
		align-items: center;
		gap: 3px;
		min-height: 24px;
		padding: 0 2px;
		border-radius: 3px;
	}

	.cue-item.active {
		background: var(--ed-accent-soft);
	}

	.cue-color {
		flex: 0 0 3px;
		align-self: stretch;
		margin: 3px 0;
		border-radius: 1px;
	}

	.cue-jump {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 4px;
		min-width: 0;
		height: 24px;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		cursor: pointer;
		font: inherit;
		text-align: left;
	}

	.cue-jump:hover {
		color: var(--ed-text);
	}

	.cue-time {
		flex-shrink: 0;
		color: var(--ed-text-faint);
		font-size: 9px;
		font-variant-numeric: tabular-nums;
	}

	.cue-name {
		overflow: hidden;
		color: var(--ed-text-muted);
		font-size: 11px;
		font-weight: 500;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.cue-preroll {
		justify-self: end;
		width: 34px;
		height: 20px;
		padding: 0 2px;
		border: 1px solid var(--ed-border);
		border-radius: 3px;
		background: var(--ed-bg);
		color: var(--ed-text);
		font: inherit;
		font-size: 10px;
		font-variant-numeric: tabular-nums;
		text-align: right;
	}

	.cue-preroll:focus {
		outline: none;
		border-color: var(--ed-accent);
		box-shadow: 0 0 0 2px var(--ed-accent-soft);
	}

	.cue-connector {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 20px;
		height: 20px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--ed-text-faint);
		cursor: grab;
	}

	.cue-connector::before {
		content: '';
		width: 9px;
		height: 9px;
		border: 1px solid currentColor;
		border-radius: 50%;
	}

	.cue-connector:hover::before {
		border-color: var(--ed-accent);
	}

	.cue-connector.connected::before {
		background: currentColor;
		box-shadow: 0 0 0 2px var(--ed-accent-soft);
	}

	.cue-connector:active {
		cursor: grabbing;
	}

	.cue-empty {
		margin: 0;
		padding: 8px;
		color: var(--ed-text-faint);
		font-size: 10px;
		line-height: 1.4;
	}

	.line-gutter {
		flex: 0 0 48px;
		overflow: hidden;
		padding: 12px 3px;
		border: 1px solid var(--ed-border);
		border-right: 0;
		border-radius: 4px 0 0 4px;
		background: var(--ed-bg-alt);
		color: var(--ed-text-faint);
		font-family: 'Courier New', 'Monaco', monospace;
		font-size: 13px;
		line-height: 1.5;
		user-select: none;
	}

	.line-row {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 3px;
		height: 19.5px;
		padding: 0 1px;
		border-radius: 2px;
	}

	.line-row.drop-target {
		background: var(--ed-accent-soft);
		outline: 1px dashed var(--ed-accent);
		outline-offset: -1px;
	}

	.line-connector {
		flex: 0 0 8px;
		width: 8px;
		height: 8px;
		border: 1px solid var(--ed-border);
		border-radius: 50%;
	}

	.line-row.drop-target .line-connector {
		border-color: var(--ed-accent);
		background: var(--ed-accent);
	}

	.line-number {
		min-width: 20px;
		padding: 0 2px;
		border-radius: 2px;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	.text-input {
		flex: 1;
		min-width: 0;
		min-height: 0;
		padding: 12px;
		border: 1px solid var(--ed-border);
		border-radius: 0 4px 4px 0;
		font-family: 'Courier New', 'Monaco', monospace;
		font-size: 13px;
		line-height: 1.5;
		background-color: var(--ed-bg-alt);
		color: var(--ed-text);
		overflow-y: auto;
		overflow-x: auto;
		resize: none;
		white-space: pre;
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

	.display-rows {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		color: var(--ed-text-muted);
		font-size: 12px;
	}

	.display-rows input {
		width: 36px;
		height: 24px;
		padding: 0 4px;
		border: 1px solid var(--ed-border);
		border-radius: 3px;
		background: var(--ed-bg-alt);
		color: var(--ed-text);
		font: inherit;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
		text-align: right;
	}

	.display-rows input:focus {
		outline: none;
		border-color: var(--ed-accent);
		box-shadow: 0 0 0 2px var(--ed-accent-soft);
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
