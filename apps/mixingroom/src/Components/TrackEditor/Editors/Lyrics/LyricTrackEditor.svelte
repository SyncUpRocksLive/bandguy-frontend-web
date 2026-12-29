<script lang="ts">
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import { uploadFilesetData } from '@shared/services/syncuprocks/musician/Api';
	import { LyricFormatVersion, type Lyric } from '@shared/parsers/lyrics/Lyrics';
	import { lyricsParser } from '@shared/parsers/lyrics/LyricsFileParser';
	import { serializeLyrics } from '@shared/parsers/lyrics/LrcWriter';
	import { ensureWords } from '@shared/parsers/lyrics/LyricEdit';
	import { validateLyricEditorText } from '@shared/parsers/lyrics/LyricEditorValidation';
	import { toast } from '@shared/ui/stores/Toasts.svelte';
	import TrackMetadata from '@/Components/TrackEditor/TrackMetadata.svelte';
	import { trackContentCache } from '@/Stores/TrackContentCache.svelte';
	import { songPlayback } from '@/Stores/SongPlayback.svelte';
	import { untrack } from 'svelte';
	import RichLyricEditor from './RichLyricEditor.svelte';

	interface Props {
		track: Track;
		songDurationMilliseconds?: number;
		onchange?: (track: Track, fields: [string]) => void;
		mode?: 'raw' | 'rich';
		saving?: boolean;
	}

	let {
		track = $bindable(),
		songDurationMilliseconds = 0,
		onchange,
		mode = $bindable('raw'),
		saving = $bindable(false)
	}: Props = $props();

	let textContent = $state('');
	let draft = $state<Lyric | null>(null);
	let draftDirty = $state(false);
	let textDirty = $state(false);
	let isLoading = $state(false);
	let error = $state<string | null>(null);
	let modeError = $state<string | null>(null);
	let loadedTrackId: number | null = null;
	let lastTrackRef: Track | null = null;

	const songEnd = $derived(songDurationMilliseconds > 0 ? songDurationMilliseconds : undefined);
	const displayFormat = $derived(
		track.format ? track.format.charAt(0).toUpperCase() + track.format.slice(1) : '—'
	);

	function currentText(): string {
		return mode === 'rich' && draft && draftDirty ? serializeLyrics(draft) : textContent;
	}

	function parseText(text: string): { ok: true; value: Lyric } | { ok: false; error: string } {
		try {
			const lyric = lyricsParser(text);
			if (lyric.lines.length === 0) return { ok: false, error: 'No timed lines found in this file.' };
			return { ok: true, value: lyric };
		} catch (err) {
			return { ok: false, error: err instanceof Error ? err.message : 'Could not parse this lyric file.' };
		}
	}

	export function isStateValid(): [isValid: boolean, errorMessage: string] {
		const validation = validateLyricEditorText(currentText());
		return [validation.valid, validation.error];
	}

	export async function save(): Promise<boolean> {
		if (saving) return false;

		const validation = validateLyricEditorText(currentText());
		if (!validation.valid) {
			error = validation.error;
			toast.error(`Could not save lyrics for "${track.name}"`, validation.error);
			return false;
		}

		// A tag/configuration-only save must not create another file version.
		if (!textDirty) {
			textContent = validation.sanitizedText;
			return true;
		}

		saving = true;
		error = null;

		try {
			const result = await uploadFilesetData(track, new Blob([validation.sanitizedText], { type: 'text/plain' }));
			if (!result.ok) {
				error = `Failed to upload file: ${result.error.message}`;
				toast.error(`Could not save lyrics for "${track.name}"`, error);
				return false;
			}

			track.fileSetId = result.value.filesetId;
			track.versionNumber = result.value.versionNumber;
			textContent = validation.sanitizedText;
			draftDirty = false;
			textDirty = false;
			trackContentCache.invalidate(track);
			return true;
		} catch (err) {
			error = `Error uploading file data: ${err instanceof Error ? err.message : 'Unknown error'}`;
			toast.error(`Could not save lyrics for "${track.name}"`, error);
			return false;
		} finally {
			saving = false;
		}
	}

	export function setMode(next: 'raw' | 'rich') {
		if (saving || next === mode) return;
		if (next === 'rich') switchToRich();
		else switchToRaw();
	}

	function switchToRich() {
		modeError = null;
		if (textContent.trim() === '') {
			draft = { type: LyricFormatVersion.Basic, duration: 0, lines: [] };
			draftDirty = false;
			mode = 'rich';
			return;
		}

		const parsed = parseText(textContent);
		if (!parsed.ok) {
			modeError = parsed.error;
			return;
		}

		// Drop duplicate/joined lines first, but do not materialise word timings until a real edit.
		const cleaned = serializeLyrics(parsed.value);
		if (cleaned !== textContent) {
			textContent = cleaned;
			textDirty = true;
			onchange?.(track, ['text']);
		}

		draft = ensureWords(parsed.value, songEnd);
		draftDirty = false;
		mode = 'rich';
	}

	function switchToRaw() {
		modeError = null;
		if (draft && draftDirty) {
			const serialized = serializeLyrics(draft);
			if (serialized !== textContent) {
				textContent = serialized;
				textDirty = true;
				onchange?.(track, ['text']);
			}
		}
		draftDirty = false;
		mode = 'raw';
	}

	function handleRawInput(event: Event & { currentTarget: HTMLTextAreaElement }) {
		textContent = event.currentTarget.value;
		textDirty = true;
		onchange?.(track, ['text']);
	}

	function handleDraftChange(next: Lyric) {
		draft = next;
		draftDirty = true;
		textDirty = true;
		onchange?.(track, ['text']);
	}

	async function loadFileData(current: Track) {
		if (!current.fileSetId) {
			textContent = '';
			return;
		}

		isLoading = true;
		error = null;

		try {
			const result = await trackContentCache.getText(current);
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
		const current = track;
		const fileId = current.fileSetId;
		const version = current.versionNumber;
		const trackId = current.id;

		untrack(() => {
			if (current !== lastTrackRef || loadedTrackId !== trackId) {
				lastTrackRef = current;
				loadedTrackId = trackId;
				mode = 'raw';
				draft = null;
				draftDirty = false;
				textDirty = false;
				modeError = null;
				textContent = '';
			}

			if (fileId) void loadFileData(current);
			else textContent = '';
		});
	});
</script>

<div class="lyric-editor">
	{#if isLoading}
		<div class="state">
			<div class="spinner"></div>
			<p>Loading lyric file…</p>
		</div>
	{:else if error && !textContent}
		<div class="state error-state">
			<p class="error-message">⚠️ {error}</p>
		</div>
	{:else}
		<div class="editor-surface">
			{#if modeError}
				<div class="mode-error" role="alert">{modeError}</div>
			{/if}

			{#if mode === 'raw'}
				<textarea
					class="raw-input"
					value={textContent}
					oninput={handleRawInput}
					disabled={saving}
					placeholder="[00:00.00]First line&#10;[00:05.00]Next line"
					aria-label="Raw lyric file"
					spellcheck="false"
				></textarea>
			{:else if draft}
				<RichLyricEditor
					lyric={draft}
					positionMs={songPlayback.positionMs}
					durationMs={songDurationMilliseconds}
					onchange={handleDraftChange}
				/>
			{/if}
		</div>

		{#if error && textContent}
			<p class="inline-error" role="alert">{error}</p>
		{/if}

		<div class="metadata-section">
			<h4>Metadata</h4>
			<TrackMetadata {track} formatLabel={displayFormat} />
		</div>
	{/if}
</div>

<style>
	.lyric-editor {
		display: flex;
		flex-direction: column;
		min-height: 0;
		height: 100%;
	}

	.editor-surface {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
		overflow: hidden;
	}

	.metadata-section {
		flex-shrink: 0;
		padding: 0 10px 10px;
	}

	.metadata-section h4 {
		margin: 0;
		padding: 8px 0 0;
		font-size: 12px;
		font-weight: 600;
		color: var(--ed-text);
		text-transform: uppercase;
		letter-spacing: 0.5px;
	}

	.raw-input {
		flex: 1;
		width: 100%;
		min-height: 0;
		padding: 10px;
		overflow-y: auto;
		border: 0;
		background: var(--ed-bg);
		color: var(--ed-text);
		font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
		font-size: 12px;
		line-height: 1.5;
		resize: none;
	}

	.state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 32px;
		color: var(--ed-text-muted);
	}

	.spinner {
		width: 22px;
		height: 22px;
		border: 2px solid var(--ed-border);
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
		color: var(--ed-danger);
	}

	.mode-error,
	.inline-error {
		margin: 0;
		padding: 8px 10px;
		background: var(--ed-danger-bg);
		color: var(--ed-danger-strong);
		font-size: 12px;
	}

	.inline-error {
		border-top: 1px solid var(--ed-danger);
	}
</style>
