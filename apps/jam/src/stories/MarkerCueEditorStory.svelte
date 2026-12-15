<script lang="ts">
	import TrackEditor from '../../../mixingroom/src/Components/TrackEditor/TrackEditor.svelte';
	import { TrackType, type Track } from '@shared/services/syncuprocks/musician/Types';
	import { serializeMarkerCueConfiguration, type MarkerCueMarker } from '@shared/services/syncuprocks/musician/MarkerCue';

	type Scenario = 'no-track' | 'no-cues' | 'empty' | 'seeded';

	interface Props {
		scenario?: Scenario;
	}

	let { scenario = 'empty' }: Props = $props();
	let tracks = $state<Track[]>([]);
	const durationMilliseconds = 180000;
	const seededMarkers: MarkerCueMarker[] = [
		{ id: 'intro', timeMs: 0, name: 'Intro', color: '#3366CC' },
		{ id: 'verse-1', timeMs: 30000, name: 'Verse 1', color: '#33AA66' },
		{ id: 'chorus', timeMs: 60000, name: 'Chorus', color: '#CC6633' }
	];

	$effect(() => {
		if (scenario === 'no-track') {
			tracks = [];
			return;
		}

		if (scenario === 'no-cues') {
			tracks = [{
				id: 2,
				songId: 1,
				name: 'Lead Guitar',
				type: TrackType.Guitar,
				format: 'Lyric',
				createdAtMsUtc: 0
			}];
			return;
		}

		const cueTrack: Track = {
			id: 1,
			songId: 1,
			name: 'Song Cues',
			type: TrackType.Global,
			format: 'MarkerCue',
			createdAtMsUtc: 0,
			configuration: serializeMarkerCueConfiguration(
				scenario === 'seeded' ? seededMarkers : [],
				durationMilliseconds
			)
		};

		if (scenario === 'seeded') {
			tracks = [
				{
					id: 2,
					songId: 1,
					name: 'Lead Guitar',
					type: TrackType.Guitar,
					format: 'Lyric',
					createdAtMsUtc: 0
				},
				cueTrack
			];
			return;
		}

		tracks = [cueTrack];
	});

	function handleCreate(
		track: Omit<Track, 'songId' | 'fileSetId' | 'id' | 'createdAtMsUtc'>
	): boolean {
		const id = Math.max(0, ...tracks.map(existing => existing.id)) + 1;
		tracks = [...tracks, {
			...track,
			id,
			songId: 1,
			createdAtMsUtc: Date.now()
		}];
		return true;
	}

	async function handleSave(track: Track): Promise<boolean> {
		tracks = tracks.map(existing => existing.id === track.id ? track : existing);
		return true;
	}

	function handleDelete(trackId: number) {
		tracks = tracks.filter(track => track.id !== trackId);
	}
</script>

<main>
	<header>
		<h1>Marker/Cue editor test bench</h1>
		<p>
			No authentication or API calls are used. Changes are held in local story state.
			Song duration: 3:00. Select a cue track to open its editor.
		</p>
	</header>
	<TrackEditor
		bind:tracks
		songDurationMilliseconds={durationMilliseconds}
		oncreatetrack={handleCreate}
		onsavetrack={handleSave}
		ondelete={handleDelete}
	/>
</main>

<style>
	main {
		display: flex;
		flex-direction: column;
		height: 600px;
		min-height: 600px;
		max-width: 1100px;
		margin: 2rem auto;
		padding: 1rem;
		font-family: Arial, sans-serif;
	}

	header {
		flex: 0 0 auto;
		margin-bottom: 0.75rem;
		color: #263445;
	}

	:global(.track-editor) {
		min-height: 0;
		flex: 1;
	}

	h1 {
		margin: 0 0 0.5rem;
		font-size: 1.5rem;
	}

	p {
		margin: 0;
	}
</style>
