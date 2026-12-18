<script lang="ts">
	import TrackStack from './TrackStack.svelte';
	import ContextualEditor from './ContextualEditor.svelte';
	import AddTrackModal from './AddTrackModal.svelte';
	import TopDetailEditor from './TopDetailEditor.svelte';
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import { type MarkerCueTrack,
		MARKER_CUE_TRACK_FORMAT,
		type CueMarker
	 } from '@shared/parsers/tracks/MarkerCueTrack';

	interface Props {
		tracks?: Track[];
		loading?: boolean;
		error?: string | null;
		songDurationMilliseconds?: number;
		ondelete?: (trackId: number) => void;
		oncreatetrack?: (track: Omit<Track, 'songId' | 'fileSetId' | 'id' | 'createdAtMsUtc'>) => Promise<boolean> | boolean | void;
		onsavetrack?: (track: Track) => Promise<boolean>;
	}

	let {
		tracks = $bindable([]),
		loading = $bindable(false),
		error = $bindable(null),
		songDurationMilliseconds = 0,
		ondelete,
		oncreatetrack,
		onsavetrack
	}: Props = $props();

	let selectedTrack: Track | null = $state(null);
	let originalTrack: Track | null = $state(null);
	let cueMarkers: CueMarker[] = $state([]);
	let cueHasChanges = $state(false);
	let showAddTrackModal = $state(false);
	let hasChanges = $state(false);
	const primaryMarkerCueTrack = $derived(
		tracks.find(track => track.format === MARKER_CUE_TRACK_FORMAT) as MarkerCueTrack
	);

	function sortCueMarkers(markers: CueMarker[]): CueMarker[] {
		return markers
			.map((marker, index) => ({ marker, index }))
			.sort((left, right) => left.marker.timeMs - right.marker.timeMs || left.index - right.index)
			.map(({ marker }) => marker);
	}

	function handleCueMarkerUpdate(markerId: string, patch: Partial<CueMarker>) {
		if (!cueMarkers.some(marker => marker.id === markerId)) return;
		cueMarkers = sortCueMarkers(cueMarkers.map(marker =>
			marker.id === markerId ? { ...marker, ...patch } : marker
		));
		cueHasChanges = true;
	}

	function handleCueMarkerDelete(markerId: string) {
		if (!cueMarkers.some(marker => marker.id === markerId)) return;
		cueMarkers = cueMarkers.filter(marker => marker.id !== markerId);
		cueHasChanges = true;
	}

	function selectTrack(track: Track) {
		if (hasChanges && selectedTrack) {
			const confirmed = confirm('You have unsaved changes. Do you want to discard them?');
			if (!confirmed) 
				return;
		}

		selectedTrack = track;
		originalTrack = JSON.parse(JSON.stringify(track));
		hasChanges = false;
	}

	function handleTrackChange(track: Track, fields: [string]) {
		if (selectedTrack) {
			console.log('TrackEditor: Track updated: id', track.id, fields);
			
			hasChanges = true;
		}
	}

	function handleRevert() {
		if (originalTrack) {
			selectedTrack = JSON.parse(JSON.stringify(originalTrack));
			hasChanges = false;
		}
	}

	function handleDeleteTrack(trackId: number) {
		if (confirm('Are you sure you want to delete this track?')) {
			ondelete?.(trackId);
			if (selectedTrack?.id === trackId) {
				selectedTrack = null;
				originalTrack = null;
				hasChanges = false;
			}
		}
	}

	function handleAddTrack() {
		showAddTrackModal = true;
	}

	async function handleCreateTrack(newTrack: Omit<Track, 'songId' | 'fileSetId' | 'id' | 'createdAtMsUtc'>) {
		if (newTrack.format === MARKER_CUE_TRACK_FORMAT && primaryMarkerCueTrack) {
			error = 'A Cue track already exists or is being created for this song.';
			showAddTrackModal = false;
			return;
		}

		console.log('TrackEditor::handleCreateTrack() Creating new track with data:', newTrack);
		showAddTrackModal = false;

		try {
			await oncreatetrack?.(newTrack);
		} catch (createError) {
			error = createError instanceof Error ? createError.message : 'Unable to create track.';
		}
	}
</script>

<div class="track-editor">
	{#if error}
		<div class="error-message">
			Error: {error}
		</div>
	{/if}

	<TopDetailEditor
		primaryCueTrack={primaryMarkerCueTrack}
		durationMilliseconds={songDurationMilliseconds}
		bind:hasChanges={cueHasChanges}
		showDetails={selectedTrack !== null && selectedTrack.format === MARKER_CUE_TRACK_FORMAT}
		oncreate={oncreatetrack}
		onsave={onsavetrack}
	/>

	<div class="editor-layout">
		<!-- Left Pane: Track Stack -->
		<TrackStack
			{tracks}
			{selectedTrack}
			onselect={selectTrack}
			ondelete={handleDeleteTrack}
			onadd={handleAddTrack}
		/>

		<!-- Right Pane: Contextual Editor -->
		{#if selectedTrack}
			<ContextualEditor
				bind:track={selectedTrack}
				bind:hasChanges={hasChanges}
				bind:loading={loading}
				onchange={handleTrackChange}
				onrevert={handleRevert}
				//{cueMarkers}
				primaryCueTrack={primaryMarkerCueTrack}
				cueDurationMilliseconds={songDurationMilliseconds}
				oncueupdate={handleCueMarkerUpdate}
				oncuedelete={handleCueMarkerDelete}
			/>
		{:else}
			<div class="no-selection">
				<p>Select a track to edit or create a new one</p>
			</div>
		{/if}
	</div>

	<!-- Add Track Modal -->
	{#if showAddTrackModal}
		<AddTrackModal
			cueTrackUnavailable={!!primaryMarkerCueTrack}
			oncreate={handleCreateTrack}
			oncancel={() => (showAddTrackModal = false)}
		/>
	{/if}
</div>

<style>
	.track-editor {
		display: flex;
		flex-direction: column;
		height: 100%;
		gap: 0;
	}

	.error-message {
		background-color: #fee;
		color: #c33;
		padding: 12px;
		border-bottom: 1px solid #fcc;
	}

	.editor-layout {
		display: flex;
		flex: 1;
		overflow: hidden;
		gap: 0;
	}

	.no-selection {
		display: flex;
		align-items: center;
		justify-content: center;
		flex: 1;
		color: #999;
		font-size: 16px;
	}
</style>
