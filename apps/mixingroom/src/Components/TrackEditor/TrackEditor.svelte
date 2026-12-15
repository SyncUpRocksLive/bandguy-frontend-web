<script lang="ts">
	import TrackStack from './TrackStack.svelte';
	import ContextualEditor from './ContextualEditor.svelte';
	import AddTrackModal from './AddTrackModal.svelte';
	import MarkerCueEditor from './MarkerCueEditor.svelte';
	import {
		MARKER_CUE_TRACK_FORMAT,
		type MarkerCueMarker
	} from '@shared/services/syncuprocks/musician/MarkerCue';
	import type { Track } from '@shared/services/syncuprocks/musician/Types';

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
	let cueMarkers: MarkerCueMarker[] = $state([]);
	let cueHasChanges = $state(false);
	let cueTrackCreationPending = $state(false);
	let showAddTrackModal = $state(false);
	let hasChanges = $state(false);
	const hasMarkerCueTrack = $derived(
		tracks.some(track => track.format === MARKER_CUE_TRACK_FORMAT)
	);
	const cueTrackUnavailable = $derived(hasMarkerCueTrack || cueTrackCreationPending);
	const cueTrackUnavailableMessage = 'A Cue track already exists or is being created for this song.';

	function sortCueMarkers(markers: MarkerCueMarker[]): MarkerCueMarker[] {
		return markers
			.map((marker, index) => ({ marker, index }))
			.sort((left, right) => left.marker.timeMs - right.marker.timeMs || left.index - right.index)
			.map(({ marker }) => marker);
	}

	function handleCueMarkerUpdate(markerId: string, patch: Partial<MarkerCueMarker>) {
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

	async function handleCreateCueTrack(
		track: Omit<Track, 'songId' | 'fileSetId' | 'id' | 'createdAtMsUtc'>
	): Promise<boolean> {
		if (cueTrackUnavailable) {
			error = cueTrackUnavailableMessage;
			return false;
		}

		if (!oncreatetrack) return false;

		cueTrackCreationPending = true;
		try {
			return (await oncreatetrack(track)) !== false;
		} catch (createError) {
			error = createError instanceof Error ? createError.message : 'Unable to create the Cue track.';
			return false;
		} finally {
			cueTrackCreationPending = false;
		}
	}

	async function handleCreateTrack(newTrack: Omit<Track, 'songId' | 'fileSetId' | 'id' | 'createdAtMsUtc'>) {
		const isCueTrack = newTrack.format === MARKER_CUE_TRACK_FORMAT;
		if (isCueTrack && cueTrackUnavailable) {
			error = cueTrackUnavailableMessage;
			showAddTrackModal = false;
			return;
		}

		console.log('TrackEditor::handleCreateTrack() Creating new track with data:', newTrack);
		showAddTrackModal = false;

		if (isCueTrack) cueTrackCreationPending = true;
		try {
			await oncreatetrack?.(newTrack);
		} catch (createError) {
			error = createError instanceof Error ? createError.message : 'Unable to create track.';
		} finally {
			if (isCueTrack) cueTrackCreationPending = false;
		}
	}

	let contextualEditorRef: ContextualEditor | null = $state(null);
</script>

<div class="track-editor">
	{#if error}
		<div class="error-message">
			Error: {error}
		</div>
	{/if}

	<MarkerCueEditor
		{tracks}
		durationMilliseconds={songDurationMilliseconds}
		bind:markers={cueMarkers}
		bind:hasChanges={cueHasChanges}
		showDetails={selectedTrack !== null && selectedTrack.format === 'MarkerCue'}
		oncreate={oncreatetrack ? handleCreateCueTrack : undefined}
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
				{cueMarkers}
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
			cueTrackUnavailable={cueTrackUnavailable}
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
