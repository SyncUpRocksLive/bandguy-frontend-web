<!--
@component
Based on track type, loads the specific editor into view

### Usage

-->
<script lang="ts">
	import MetronomeTrackEditor from './Editors/MetronomeTrackEditor.svelte';
	import TextTrackEditor from './Editors/TextTrackEditor.svelte';
	import MarkerCueDetails from './Editors/MarkerCueDetails.svelte';
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import { type MarkerCueTrack,
		isMarkerCueTrack,
		type CueMarker
	 } from '@shared/parsers/tracks/MarkerCueTrack';

	interface Props {
		track: Track;
		hasChanges?: boolean;
		loading?: boolean;
		onchange?: (track: Track, fields: [string]) => void;
		onrevert?: () => void;
		primaryCueTrack: MarkerCueTrack | undefined;
		cueDurationMilliseconds?: number;
		oncueupdate?: (markerId: string, patch: Partial<CueMarker>) => void;
		oncuedelete?: (markerId: string) => void;
	}

	let { 
		track = $bindable(), 
		hasChanges = $bindable(false), 
		loading = $bindable(false), 
		onchange,
		onrevert,
		primaryCueTrack,
		cueDurationMilliseconds = 0,
		oncueupdate,
		oncuedelete
	}: Props = $props();

	let markers = $derived.by(() => primaryCueTrack?.markers ?? []);

	function handleSave() {
		if (loading || !hasChanges) {
			return;
		}

		if (currentEditorRef) {
			let [isValid, errorMessage] = currentEditorRef.isStateValid();
			if (!isValid) {
				// TODO: Replace with proper UI error display
				console.error('ContextualEditor: Track state is invalid:', errorMessage);
				return;
			}

			console.log('ContextualEditor: Save invoked...');
			currentEditorRef.save();
			hasChanges = false;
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
		{#if !isMarkerCueTrack(track)}
			<div class="button-group">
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
			</div>
		{/if}
	</div>

	<!-- Content Area (Format-specific editor) -->
	<div class="editor-content">
		{#if track.format === 'audio'}
			 <b>Unsupported format</b>
		{:else if isMarkerCueTrack(track)}
			<MarkerCueDetails
				cueTrack={track as MarkerCueTrack}
				durationMilliseconds={cueDurationMilliseconds}
				onupdate={oncueupdate}
				ondelete={oncuedelete}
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
		background-color: #fff;
		overflow: hidden;
	}

	.editor-top-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16px;
		border-bottom: 1px solid #ddd;
		background-color: #fafafa;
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
		color: #0066cc;
	}

	.track-display em {
		color: #666;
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
		background-color: #0066cc;
		color: white;
	}

	.btn-primary:not(:disabled):hover {
		background-color: #0052a3;
	}

	.btn-secondary {
		background-color: #f0f0f0;
		color: #333;
		border-color: #ddd;
	}

	.btn-secondary:not(:disabled):hover {
		background-color: #e0e0e0;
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
		color: #999;
	}

	.unsupported-format p {
		margin: 0;
	}
</style>
