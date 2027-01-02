<script lang="ts">
	import TrackStack from './TrackStack.svelte';
	import QuotaError from '../QuotaError.svelte';
	import ContextualEditor from './ContextualEditor.svelte';
	import AddTrackModal from './AddTrackModal.svelte';
	import TopDetailEditor from './TopDetailEditor.svelte';
	import MonitorDock from '@/Components/Monitor/MonitorDock.svelte';
	import { monitorSelection } from '@/Stores/MonitorSelection.svelte';
	import { songPlayback } from '@/Stores/SongPlayback.svelte';
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import { isAudioTrack, type AudioUploadProgress } from '@shared/parsers/tracks/AudioTrack';
	import { isDrumTabTrack } from '@shared/parsers/tracks/DrumTabTrack';
	import { type MarkerCueTrack,
		isGlobalCueTrack,
		MARKER_CUE_TRACK_FORMAT,
		type CueMarker
	 } from '@shared/parsers/tracks/MarkerCueTrack';
	import { LogInfo } from '@shared/services/Logger';
	import { toast } from '@shared/ui/stores/Toasts.svelte';
	import { untrack } from 'svelte';

	interface Props {
		tracks?: Track[];
		loading?: boolean;
		error?: string | null;
		songDurationMilliseconds?: number;
		ondelete?: (trackId: number) => void;
		oncreatetrack?: (
			track: Omit<Track, 'songId' | 'fileSetId' | 'id' | 'createdAtMsUtc'>,
			uploadFile?: File,
			onProgress?: AudioUploadProgress,
			signal?: AbortSignal
		) => Promise<boolean> | boolean | void;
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
	let showAddTrackModal = $state(false);
	let hasChanges = $state(false);
	const primaryMarkerCueTrack = $derived(
		tracks.find(track => track.format === MARKER_CUE_TRACK_FORMAT) as MarkerCueTrack
	);
	// Basic tier allows one audio track per song; the API enforces it, the dialog just stops offering a second.
	const audioTrackExists = $derived(tracks.some(track => isAudioTrack(track)));
	const drumTrackExists = $derived(tracks.some(track => isDrumTabTrack(track)));

	// Every track starts unmuted on first load; muting afterwards is the user's choice.
	// Read `tracks` outside `untrack` so a reset (or a mute) does not re-apply defaults.
	$effect(() => {
		const currentTracks = tracks;
		untrack(() => monitorSelection.ensureDefaults(currentTracks));
	});

	$effect(() => {
		return () => {
			monitorSelection.reset();
			songPlayback.reset();
		};
	});

	// If/when the primary cue changed, and it was selected, update the selectedTrack reference to the new primary cue track
	$effect(() => {
		if (primaryMarkerCueTrack && selectedTrack?.id === primaryMarkerCueTrack.id) {
			selectedTrack = primaryMarkerCueTrack;
		}
	});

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

	function handleTrackSaved(track: Track) {
		if (selectedTrack?.id !== track.id) return;
		originalTrack = JSON.parse(JSON.stringify(track));
		hasChanges = false;
	}

	async function handleRenameTrack(track: Track, name: string) {
		const nextName = name.trim();
		if (!nextName || nextName === track.name || isGlobalCueTrack(track)) return;

		const previousName = track.name;
		track.name = nextName;

		try {
			if (onsavetrack) {
				const saved = await onsavetrack(track);
				if (saved === false) throw new Error('The track name was not saved.');
			}

			if (selectedTrack?.id === track.id) {
				originalTrack = JSON.parse(JSON.stringify(selectedTrack));
			}
		} catch (renameError) {
			track.name = previousName;
			if (selectedTrack?.id === track.id) {
				originalTrack = JSON.parse(JSON.stringify(selectedTrack));
			}
			toast.error(
				`Could not rename "${previousName}"`,
				renameError instanceof Error ? renameError.message : 'The track name was not saved.'
			);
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

	function handleTrackCreated(track: Track) {
		tracks = [...tracks, track];
		selectedTrack = track;
		originalTrack = JSON.parse(JSON.stringify(track));
		hasChanges = false;
	}

	async function handleCreateTrack(
		newTrack: Omit<Track, 'songId' | 'fileSetId' | 'id' | 'createdAtMsUtc'>,
		uploadFile?: File,
		onProgress?: AudioUploadProgress,
		signal?: AbortSignal
	) {
		if (newTrack.format === MARKER_CUE_TRACK_FORMAT && primaryMarkerCueTrack) {
			error = 'A Cue track already exists or is being created for this song.';
			showAddTrackModal = false;
			return false;
		}

		console.log('TrackEditor::handleCreateTrack() Creating new track with data:', newTrack);

		try {
			const created = await oncreatetrack?.(newTrack, uploadFile, onProgress, signal);
			if (created === false) {
				error = 'Unable to create track.';
				return false;
			}

			showAddTrackModal = false;
			return true;
		} catch (createError) {
			error = createError instanceof Error ? createError.message : 'Unable to create track.';
			return false;
		}
	}
</script>

<div class="track-editor">
	{#if error}
		<div class="error-message">
			<QuotaError {error} />
		</div>
	{/if}

	<TopDetailEditor
		primaryCueTrack={primaryMarkerCueTrack}
		durationMilliseconds={songDurationMilliseconds}
		showDetails={selectedTrack !== null && selectedTrack.format === MARKER_CUE_TRACK_FORMAT}
		originalConfiguration={originalTrack?.format === MARKER_CUE_TRACK_FORMAT ? originalTrack.configuration : undefined}
		oncreate={oncreatetrack}
		onsave={onsavetrack}
		onsaved={handleTrackSaved}
	/>

	<div class="editor-layout">
		<!-- Left Pane: Track Stack -->
		<TrackStack
			{tracks}
			{selectedTrack}
			ispinned={(trackId) => monitorSelection.isPinned(trackId)}
			ontogglepin={(track) => monitorSelection.toggle(track.id)}
			onselect={selectTrack}
			ondelete={handleDeleteTrack}
			onrename={handleRenameTrack}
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
				oncreated={handleTrackCreated}
				onsaved={handleTrackSaved}
				onsavetrack={onsavetrack}
				cueTrack={primaryMarkerCueTrack}
				cueDurationMilliseconds={songDurationMilliseconds}
			/>
		{:else}
			<div class="no-selection">
				<p>Select a track to edit or create a new one</p>
			</div>
		{/if}
	</div>

	<MonitorDock {tracks} songDurationMilliseconds={songDurationMilliseconds} />

	<!-- Add Track Modal -->
	{#if showAddTrackModal}
		<AddTrackModal
			cueTrackUnavailable={!!primaryMarkerCueTrack}
			audioTrackUnavailable={audioTrackExists}
			drumTrackUnavailable={drumTrackExists}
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
		min-height: 0;
		gap: 0;
	}

	.error-message {
		background-color: var(--ed-danger-bg);
		color: var(--ed-danger-strong);
		padding: 12px;
		border-bottom: 1px solid var(--ed-danger);
	}

	.editor-layout {
		display: flex;
		flex: 1;
		min-height: 0;
		overflow: hidden;
		gap: 0;
	}

	.no-selection {
		display: flex;
		align-items: center;
		justify-content: center;
		flex: 1;
		color: var(--ed-text-faint);
		font-size: 16px;
	}
</style>
