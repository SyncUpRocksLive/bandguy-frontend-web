<!--
@component
Based on track type, loads the specific editor into view

### Usage

-->
<script lang="ts">
	import MetronomeTrackEditor from './Editors/MetronomeTrackEditor.svelte';
	import TextTrackEditor from './Editors/TextTrackEditor.svelte';
	import MarkerCueDetails from './Editors/MarkerCueDetails.svelte';
	import AudioTrackEditor from '@/Components/TrackEditor/Editors/AudioTrackEditor.svelte';
	import { isAudioTrack } from '@shared/parsers/tracks/AudioTrack';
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
		cueDurationMilliseconds?: number;
	}

	let { 
		track = $bindable(), 
		hasChanges = $bindable(false), 
		loading = $bindable(false), 
		onchange,
		onrevert,
		cueDurationMilliseconds = 0,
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
			void Promise.resolve(currentEditorRef.save()).then((saved: boolean | void) => {
				// Only drop the dirty flag when the save actually succeeded (editors return false on failure)
				if (saved !== false) {
					hasChanges = false;
				}
			});
		} else {
			console.warn('ContextualEditor: No editor reference available to save');
		}
	}

	let currentEditorRef: MetronomeTrackEditor | TextTrackEditor | null = $state(null);
</script>

<div class="contextual-editor">
	<!-- Top Bar -->
	<div class="editor-top-bar">
		<div class="track-header">
			<span class="track-display"
				>Track: <strong>{track.name}</strong>
				<em>({track.type})</em></span
			>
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
				{#if !isMarkerCueTrack(track) && !isAudioTrack(track)}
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

	<!-- Content Area (Format-specific editor) -->
	<div class="editor-content">
		{#if isAudioTrack(track)}
			<AudioTrackEditor bind:track />
		{:else if isMarkerCueTrack(track)}
			<MarkerCueDetails
				cueTrack={track as MarkerCueTrack}
				durationMilliseconds={cueDurationMilliseconds}
			/>
		{:else if track.format === 'metronome'}
			<!-- <MetronomeTrackEditor {track} {onchange} /> -->
			 <b>Unsupported format</b>
		{:else if track.format.toUpperCase() === 'LYRIC' || track.format.toUpperCase() === 'TAB' || track.format.toUpperCase() === 'TEXT'}
			<TextTrackEditor 
				bind:this={currentEditorRef}
				bind:track={track} 
				{onchange} />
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
		background-color: var(--ed-bg);
		overflow: hidden;
	}

	.editor-top-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16px;
		border-bottom: 1px solid var(--ed-border);
		background-color: var(--ed-bg-alt);
		flex-shrink: 0;
		gap: 16px;
	}

	.track-header {
		font-size: 14px;
		font-weight: 500;
	}

	.track-display {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.track-display strong {
		color: var(--ed-accent);
	}

	.track-display em {
		color: var(--ed-text-muted);
		font-style: normal;
		font-weight: normal;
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
