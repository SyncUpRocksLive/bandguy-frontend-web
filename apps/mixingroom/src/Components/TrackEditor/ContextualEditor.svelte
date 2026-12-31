<!--
@component
Based on track type, loads the specific editor into view

### Usage

-->
<script lang="ts">
	import MetronomeTrackEditor from './Editors/MetronomeTrackEditor.svelte';
	import TextTrackEditor from './Editors/TextTrackEditor.svelte';
	import LyricTrackEditor from './Editors/Lyrics/LyricTrackEditor.svelte';
	import MarkerCueDetails from './Editors/MarkerCueDetails.svelte';
	import AudioTrackEditor from '@/Components/TrackEditor/Editors/AudioTrackEditor.svelte';
	import DrumTabEditor from '@/Components/TrackEditor/Editors/DrumTabEditor.svelte';
	import TrackTagsInput from './TrackTagsInput.svelte';
	import { isAudioTrack } from '@shared/parsers/tracks/AudioTrack';
	import { isDrumTabTrack } from '@shared/parsers/tracks/DrumTabTrack';
	import { writeTrackTags } from '@shared/parsers/tracks/TrackTags';
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import { type MarkerCueTrack,
		isGlobalCueTrack,
		isMarkerCueTrack,
	 } from '@shared/parsers/tracks/MarkerCueTrack';
	import { toast } from '@shared/ui/stores/Toasts.svelte';
	import { isMonitorableTrack, monitorSelection } from '@/Stores/MonitorSelection.svelte';

	interface Props {
		track: Track;
		hasChanges?: boolean;
		loading?: boolean;
		onchange?: (track: Track, fields: [string]) => void;
		onrevert?: () => void;
		oncreated?: (track: Track) => void;
		onsaved?: (track: Track) => void;
		cueDurationMilliseconds?: number;
		onsavetrack?: (track: Track) => Promise<boolean>;
		cueTrack?: MarkerCueTrack;
	}

	let { 
		track = $bindable(), 
		hasChanges = $bindable(false), 
		loading = $bindable(false), 
		onchange,
		onrevert,
		oncreated,
		onsaved,
		cueDurationMilliseconds = 0,
		onsavetrack,
		cueTrack,
	}: Props = $props();

	function handleSave() {
		if (loading || !hasChanges) {
			return;
		}

		if (currentEditorRef) {
			let [isValid, errorMessage] = currentEditorRef.isStateValid();
			if (!isValid) {
				console.error('ContextualEditor: Track state is invalid:', errorMessage);

				// Never fail silently - say why the save was rejected.
				toast.error(`Could not save track "${track.name}"`, errorMessage);
				return;
			}

			console.log('ContextualEditor: Save invoked...');
			void Promise.resolve(currentEditorRef.save()).then(async (saved: boolean | void) => {
				// Only drop the dirty flag when the save actually succeeded (editors return false on failure)
				if (saved === false) return;

				// The lyric editor saves file bytes only, so persist configuration (tags) separately.
				if (tagsDirty && onsavetrack && !await onsavetrack(track)) {
					toast.error(`Could not save tags for "${track.name}"`, 'The track tags were not saved.');
					return;
				}

				tagsDirty = false;
				hasChanges = false;
				onsaved?.(track);
			});
		} else if (onsavetrack) {
			void onsavetrack(track).then((saved) => {
				if (saved !== false) {
					tagsDirty = false;
					hasChanges = false;
					onsaved?.(track);
				}
			});
		} else {
			console.warn('ContextualEditor: No editor reference available to save');
		}
	}

	function handleTagsChange(tags: string[]) {
		const configuration = writeTrackTags(track.configuration, tags);
		if (configuration === track.configuration) return;

		track.configuration = configuration;
		tagsDirty = true;
		if (isMarkerCueTrack(track)) {
			(track as MarkerCueTrack).hasChanges = true;
		} else {
			onchange?.(track, ['configuration']);
		}
	}

	let currentEditorRef: MetronomeTrackEditor | TextTrackEditor | LyricTrackEditor | null = $state(null);
	let lyricMode = $state<'raw' | 'rich'>('raw');
	let lyricSaving = $state(false);
	let textConverting = $state(false);
	let textCanClone = $state(false);
	let lastEditorTrackId: number | null = null;
	let tagsDirty = $state(false);

	const isLyricEditor = $derived(track.format.toUpperCase() === 'LYRIC');
	const isTextCloneable = $derived(track.format.toUpperCase() === 'TEXT');
	const displayTrackName = $derived(isGlobalCueTrack(track) ? 'Cue' : track.name);

	$effect(() => {
		if (track.id === lastEditorTrackId) return;
		lastEditorTrackId = track.id;
		lyricMode = 'raw';
		textConverting = false;
		textCanClone = false;
		tagsDirty = false;
	});

	function setLyricMode(next: 'raw' | 'rich') {
		if (currentEditorRef && 'setMode' in currentEditorRef) {
			currentEditorRef.setMode(next);
		}
	}

	function cloneToTimedLyric() {
		if (currentEditorRef && 'convertToTimedLyric' in currentEditorRef) {
			void currentEditorRef.convertToTimedLyric();
		}
	}
</script>

<div class="contextual-editor">
	<!-- Top Bar -->
	<div class="editor-top-bar">
		<div class="track-header">
			<strong class="track-name" title={displayTrackName}>{displayTrackName}</strong>
			{#if isTextCloneable}
				<button
					type="button"
					class="btn-clone"
					disabled={textConverting || !textCanClone || loading}
					title="Creates a new LYRIC track; the original text track stays."
					onclick={cloneToTimedLyric}
				>
					Clone to Timed Lyric
				</button>
			{/if}
			{#if isLyricEditor}
				<div class="mode-toggle" role="group" aria-label="Lyric editor mode">
					<button
						type="button"
						class={lyricMode === 'raw' ? 'active' : ''}
						disabled={lyricSaving || loading}
						aria-pressed={lyricMode === 'raw'}
						title="Raw LRC text"
						onclick={() => setLyricMode('raw')}
					>
						Text
					</button>
					<button
						type="button"
						class={lyricMode === 'rich' ? 'active' : ''}
						disabled={lyricSaving || loading}
						aria-pressed={lyricMode === 'rich'}
						title="Timed line and word editing"
						onclick={() => setLyricMode('rich')}
					>
						Advanced
					</button>
				</div>
			{/if}
		</div>
		{#if !isGlobalCueTrack(track)}
			<div class="button-group">
				{#if isMonitorableTrack(track)}
					<button
						class="btn btn-monitor"
						class:pinned={monitorSelection.isPinned(track.id)}
						title={monitorSelection.isPinned(track.id) ? 'Mute in monitor' : 'Unmute in monitor'}
						aria-pressed={monitorSelection.isPinned(track.id)}
						onclick={() => monitorSelection.toggle(track.id)}
					>
						🎧 {monitorSelection.isPinned(track.id) ? 'In monitor' : 'Muted'}
					</button>
				{/if}
				{#if !isMarkerCueTrack(track)}
					<button
						class="btn btn-secondary"
						disabled={!hasChanges || loading}
						onclick={onrevert}
						title="Discard changes"
					>
						Revert
					</button>
					<button
						class="btn btn-primary"
						disabled={!hasChanges || loading}
						onclick={handleSave}
						title="Save changes"
					>
						{loading ? 'Saving...' : 'Save Track'}
					</button>
				{/if}
			</div>
		{/if}
	</div>

	<TrackTagsInput {track} disabled={loading} onchange={handleTagsChange} />

	<!-- Content Area (Format-specific editor) -->
	<div class="editor-content">
		{#if isAudioTrack(track)}
			<AudioTrackEditor bind:track />
		{:else if isDrumTabTrack(track)}
			<DrumTabEditor bind:track {onsavetrack} {onchange} {cueTrack} />
		{:else if isMarkerCueTrack(track)}
			<MarkerCueDetails
				cueTrack={track as MarkerCueTrack}
				durationMilliseconds={cueDurationMilliseconds}
			/>
		{:else if track.format === 'metronome'}
			<!-- <MetronomeTrackEditor {track} {onchange} /> -->
			 <b>Unsupported format</b>
		{:else if track.format.toUpperCase() === 'LYRIC'}
			<LyricTrackEditor
				bind:this={currentEditorRef}
				bind:track
				bind:mode={lyricMode}
				bind:saving={lyricSaving}
				songDurationMilliseconds={cueDurationMilliseconds}
				{onchange}
			/>
		{:else if track.format.toUpperCase() === 'TAB' || track.format.toUpperCase() === 'TEXT'}
			<TextTrackEditor
				bind:this={currentEditorRef}
				bind:track
				bind:converting={textConverting}
				bind:canConvert={textCanClone}
				songDurationMilliseconds={cueDurationMilliseconds}
				{onsavetrack}
				{cueTrack}
				{onchange}
				{oncreated} />
		{:else}
			<div class="unsupported-format">
				<p>Format <strong>{track.format}</strong> is not yet supported</p>
			</div>
		{/if}
	</div>
</div>

<style>
	.contextual-editor {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
		background-color: var(--ed-bg);
		overflow: hidden;
	}

	.editor-top-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px 16px;
		border-bottom: 1px solid var(--ed-border);
		background-color: var(--ed-bg-alt);
		flex-shrink: 0;
		gap: 16px;
	}

	.track-header {
		display: flex;
		align-items: center;
		gap: 16px;
		min-width: 0;
	}

	.track-name {
		color: var(--ed-accent);
		font-size: 14px;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.btn-clone {
		padding: 4px 10px;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		background: var(--ed-bg);
		color: var(--ed-text-muted);
		cursor: pointer;
		font: inherit;
		font-size: 12px;
		flex-shrink: 0;
	}

	.btn-clone:hover:not(:disabled) {
		color: var(--ed-accent);
		border-color: var(--ed-accent);
	}

	.btn-clone:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.mode-toggle {
		display: inline-flex;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		overflow: hidden;
		flex-shrink: 0;
	}

	.mode-toggle button {
		padding: 4px 10px;
		border: 0;
		background: var(--ed-bg);
		color: var(--ed-text-muted);
		cursor: pointer;
		font: inherit;
		font-size: 12px;
	}

	.mode-toggle button + button {
		border-left: 1px solid var(--ed-border);
	}

	.mode-toggle button.active {
		background: var(--ed-accent);
		color: var(--ed-on-color);
	}

	.mode-toggle button:disabled {
		cursor: default;
		opacity: 0.6;
	}

	.button-group {
		display: flex;
		gap: 8px;
	}

	.btn {
		padding: 8px 16px;
		border: 1px solid transparent;
		border-radius: 4px;
		font-size: 14px;
		cursor: pointer;
		transition: all 0.2s;
		font-weight: 500;
	}

	.btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.btn-primary {
		background-color: var(--ed-accent);
		color: var(--ed-on-color);
	}

	.btn-primary:not(:disabled):hover {
		background-color: var(--ed-accent-hover);
	}

	.btn-secondary {
		background-color: var(--ed-bg-sunken);
		color: var(--ed-text);
		border-color: var(--ed-border);
	}

	.btn-secondary:not(:disabled):hover {
		background-color: var(--ed-border);
	}

	.btn-monitor {
		background-color: var(--ed-bg-sunken);
		color: var(--ed-text-muted);
		border-color: var(--ed-border);
		font-size: 12px;
	}

	.btn-monitor.pinned {
		color: var(--ed-accent);
		border-color: var(--ed-accent);
		background-color: var(--ed-accent-soft);
	}

	.editor-content {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		padding: 24px;
	}

	.unsupported-format {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 100%;
		color: var(--ed-text-faint);
	}

	.unsupported-format p {
		margin: 0;
	}
</style>
