<script lang="ts">
	import { auth } from "@shared/ui/stores/Auth.svelte";
	import { router } from "@/Router.svelte";
	import GapEditor from "./GapEditor.svelte";
	import { msToHMS } from "@shared/display/DisplayHelpers";
	import { getSetComplete, getSongsOverview, saveSetlistConfiguration, saveSetsOverview } from "@shared/services/syncuprocks/musician/Api";
	import type { SetComplete, SongOverview } from "@shared/services/syncuprocks/musician/Types";
	import {
		FIRST_SONG_POSITION,
		defaultTransition,
		parseSetlistConfiguration,
		serializeSetlistConfiguration,
		type SetlistTransition
	} from "@shared/setlist/SetlistConfiguration";

	interface Props<T> {
		setId: number;
	}

	let {
		setId = $bindable(),
	}: Props<any> = $props();

	let songs: SongOverview[] = $state([]);
	let setSongs: SongOverview[] = $state([]);
	let loading = $state(false);
	let error: string | null = $state(null);
	let setComplete: SetComplete | null = $state(null);
	let draggedSongId: number | null = $state(null);
	let dragOverSongId: number | null = $state(null);
	let dragPosition: 'above' | 'below' | null = $state(null);
	let availableFilter = $state('');
	let hasChanges = $state(false);
	/** Pacing for the gap after each song, keyed by that song's id so reordering keeps it attached. */
	let gaps = $state<Record<number, SetlistTransition>>({});

	let availableSongs = $derived(
		songs.filter(song => !setSongs.some(setSong => setSong.id === song.id))
	);

	let filteredAvailableSongs = $derived(
		availableSongs.filter(song => song.name.toLowerCase().includes(availableFilter.toLowerCase()))
	);

	$effect(() => {
		if (setId > 0) {
			loadSet();
		}

		fetchSongs();
	});

	async function loadSet() {
		if (!auth.user?.userId) return;

		loading = true;
		error = null;
		try {
			const result = await getSetComplete(setId, false);
			if (result.ok) {
				setComplete = result.value!;
				console.log('Fetched set details:', setComplete);
				setSongs = setComplete.songs
					.map((song) => ({ id: song.id, name: song.name, setOrder: song.setOrder }))
					.sort((a, b) => a.setOrder - b.setOrder);

				const configuration = parseSetlistConfiguration(setComplete.configuration);
				gaps = configuration.transitions.reduce<Record<number, SetlistTransition>>((acc, transition) => {
					// Key 0 holds the gap before the first song; every other gap belongs to the song before it.
					const key = transition.afterPosition === FIRST_SONG_POSITION
						? FIRST_SONG_POSITION
						: setSongs[transition.afterPosition - 1]?.id;
					if (key !== undefined) acc[key] = transition;
					return acc;
				}, {});
			} else {
				error = result.error.message;
			}
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unknown error';
		} finally {
			loading = false;
		}
	}

	async function fetchSongs() {
		if (!auth.user?.userId) return;

		loading = true;
		error = null;
		try {
			const result = await getSongsOverview();
			if (result.ok) {
				songs = result.value.sort((a, b) => a.name.localeCompare(b.name));
				console.log('Fetched songs:', songs);
			} else {
				error = result.error.message;
			}
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unknown error';
		} finally {
			loading = false;
		}
	}

	function addSong(song: SongOverview) {
		if (setSongs.some((setSong) => setSong.id === song.id)) 
			return;

		// Add to front of set and adjust everything down
		song.setOrder = 0;
		let newSetOrder = 1;
		for (const setSong of setSongs) {
			setSong.setOrder = newSetOrder++;
		}

		setSongs = [song, ...setSongs];

		hasChanges = true;
	}

	function removeSong(song: SongOverview) {
		setSongs = setSongs
			.filter((setSong) => setSong.id !== song.id)
			.map((setSong, index) => ({ ...setSong, setOrder: index + 1 }));

		hasChanges = true;
	}

	function dragStart(event: DragEvent, songId: number) {
		draggedSongId = songId;
		event.dataTransfer?.setData('text/plain', String(songId));
		event.dataTransfer?.setData('application/x-song', String(songId));
		event.dataTransfer!.effectAllowed = 'move';
	}

	function dragEnd() {
		draggedSongId = null;
		dragOverSongId = null;
		dragPosition = null;
	}

	function dragOver(event: DragEvent, songId: number) {
		event.preventDefault();

		if (draggedSongId === null || draggedSongId === songId) {
			dragOverSongId = null;
			dragPosition = null;
			return;
		}

		dragOverSongId = songId;

		// Find the song row element (traverse up from event target if needed)
		let targetElement = event.target as HTMLElement;
		while (targetElement && !targetElement.classList.contains('song-row')) {
			targetElement = targetElement.parentElement as HTMLElement;
		}

		if (!targetElement) return;

		// Determine if we're above or below the middle of the song row
		const rect = targetElement.getBoundingClientRect();
		const y = event.clientY - rect.top;
		const height = rect.height;
		const deadZone = 8; // pixels of dead zone in center to prevent flickering

		if (y < height / 2 - deadZone) {
			dragPosition = 'above';
		} else if (y > height / 2 + deadZone) {
			dragPosition = 'below';
		}
		// If in dead zone, keep current position
	}

	function dropOnSong(event: DragEvent, songId: number) {
		event.preventDefault();
		if (draggedSongId === null || draggedSongId === songId || dragPosition === null) {
			dragEnd();
			return;
		}

		reorderSong(draggedSongId, songId, dragPosition);
		dragEnd();
	}

	function reorderSong(dragSongId: number, targetSongId: number, position: 'above' | 'below') {
		const currentIndex = setSongs.findIndex((song) => song.id === dragSongId);
		const targetIndex = setSongs.findIndex((song) => song.id === targetSongId);
		if (currentIndex < 0 || targetIndex < 0 || currentIndex === targetIndex) return;

		const nextSongs = [...setSongs];
		const [moved] = nextSongs.splice(currentIndex, 1);

		// Insert at the correct position
		let insertIndex = targetIndex;
		if (position === 'below') {
			insertIndex = targetIndex + 1;
		}

		// Adjust insert index if we removed an item before this position
		if (currentIndex < insertIndex) {
			insertIndex--;
		}

		nextSongs.splice(insertIndex, 0, moved);

		// Update setOrder for all songs
		setSongs = nextSongs.map((song, index) => ({ ...song, setOrder: index + 1 }));

		hasChanges = true;
	}

	function gapBefore(key: number): SetlistTransition {
		return gaps[key] ?? defaultTransition(FIRST_SONG_POSITION);
	}

	function updateGap(key: number, patch: Partial<SetlistTransition>) {
		gaps[key] = { ...gapBefore(key), ...patch };
		gaps = { ...gaps };
		hasChanges = true;
	}

	/** Positions come from the current order, so the stored gaps always match the songs on screen. */
	function configurationForSave(): string | null {
		const beforeFirst = gaps[FIRST_SONG_POSITION];
		const transitions: SetlistTransition[] = [];

		if (beforeFirst) transitions.push({ ...beforeFirst, afterPosition: FIRST_SONG_POSITION });

		setSongs.forEach((song, index) => {
			const transition = gaps[song.id];
			if (transition) transitions.push({ ...transition, afterPosition: index + 1 });
		});

		return serializeSetlistConfiguration({ transitions });
	}

	async function saveSet() {
		if (!hasChanges) {
			return;
		}

		console.log('Saving set with songs:', setSongs);

		loading = true;
		error = null;
		try {
			// TODO: DO NOT USE HIS METHOD. IT CACHES!!! And returns more than we need
			const result = await saveSetsOverview(setId, setSongs);
			if (result.ok) {
				const configuration = await saveSetlistConfiguration(setId, configurationForSave());
				if (!configuration.ok) {
					error = configuration.error.message;
					return;
				}
				console.log('Set saved successfully, new setId:', result.value);
				router.replace('Setlists');
				// Optionally, you could also update the local state here if you want to stay on the page
				hasChanges = false;
			} else {
				error = result.error.message;
			}
		} catch (err) {
			error = err instanceof Error ? err.message : 'Unknown error';
		} finally {
			loading = false;
		}
	}
</script>

<section class="song-editor-form">
	<div class="form-heading">
		<div class="header-content">
			{#if setComplete}
				<h3>Set "{setComplete.name}"</h3>
				<p class="hint">Drag songs on the right to reorder the set. Add available songs from the left.</p>
			{/if}
			<div class="header-buttons">
				<button class="control-btn" onclick={saveSet} disabled={!hasChanges}>Save</button>
				<button class="control-btn cancel-btn" onclick={() => router.back('Setlists')}>Cancel</button>
			</div>
		</div>
	</div>

	{#if loading}
		<div class="status-box">Loading songs...</div>
	{:else if error}
		<div class="status-box error">{error}</div>
	{:else}
		<div class="song-panels">
			<div class="song-panel available-panel">
				<div class="panel-header">
					<h3>Available Songs</h3>
				</div>
				<div class="filter-row">
				<input
					type="text"
					placeholder="Filter available songs..."
					class="search-input"
					bind:value={availableFilter}
				/>
			</div>
			{#if filteredAvailableSongs.length > 0}
					<ul class="song-list">
						{#each filteredAvailableSongs as song}
							<li class="song-row">
								<div class="song-details">
									<span class="song-title">{song.name}</span>
									<span class="song-meta">{song.setOrder ? `Order ${song.setOrder}` : 'Not in set'}{song.durationMs ? ` • ${msToHMS(song.durationMs)}` : ''}</span>
								</div>
								<button type="button" class="btn btn-small btn-add" onclick={() => addSong(song)}>
									Add
								</button>
							</li>
						{/each}
					</ul>
				{:else}
				<div class="empty-state">
					{availableSongs.length === 0
						? 'All songs are currently in the set.'
						: 'No available songs match your filter.'}
				</div>			{/if}
		</div>
			<div class="song-panel set-panel">
				<div class="panel-header">
					<h3>Set Songs</h3>
					<span class="panel-count">{setSongs.length} song{setSongs.length === 1 ? '' : 's'}</span>
				</div>
				{#if setSongs.length > 0}
					<ul class="song-list" ondragover={(event) => event.preventDefault()}>
						<GapEditor
							gap={gapBefore(0)}
							allowBreak={false}
							label="first song"
							onchange={(patch) => updateGap(0, patch)}
						/>
						{#each setSongs as song, index (song.id)}
							<li
								class="song-row right-row {dragOverSongId === song.id ? `drag-over drag-${dragPosition}` : ''}"
								draggable="true"
								ondragstart={(event) => dragStart(event, song.id)}
								ondragend={dragEnd}
								ondragover={(event) => dragOver(event, song.id)}
								ondrop={(event) => dropOnSong(event, song.id)}
							>
								<div class="song-drag-handle">☰</div>
								<div class="song-details">
									<span class="song-title">{song.name}</span>
									<span class="song-meta">Order {index + 1}{song.durationMs ? ` • ${msToHMS(song.durationMs)}` : ''}</span>
								</div>
								<button type="button" class="btn btn-small btn-remove" onclick={() => removeSong(song)}>
									🗑️
								</button>
							</li>
							{#if index < setSongs.length - 1}
								<GapEditor
									gap={gapBefore(song.id)}
									allowBreak={true}
									label="then"
									onchange={(patch) => updateGap(song.id, patch)}
								/>
							{/if}
						{/each}
					</ul>
				{:else}
					<div class="empty-state">No songs are currently assigned to this set.</div>
				{/if}
			</div>
		</div>
	{/if}
</section>

<style>
	.song-editor-form {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.form-heading {
		background: var(--sg-surface);
		border: 1px solid var(--sg-border);
		border-radius: 12px;
		padding: 2rem;
		transition: all 0.3s ease;
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.form-heading:hover {
		border-color: var(--sg-border-strong);
		background: var(--sg-surface-hover);
	}

	.header-content {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.form-heading h2 {
		margin: 0;
		font-size: 1.8rem;
		color: var(--sg-text-strong);
	}

	.header-buttons {
		display: flex;
		gap: 0.5rem;
	}

	.control-btn {
		background: var(--sg-accent);
		color: var(--sg-text-strong);
		border: none;
		padding: 0.75rem 1.5rem;
		border-radius: 6px;
		font-size: 0.9rem;
		font-weight: 600;
		cursor: pointer;
		transition: all 0.2s ease;
		text-transform: uppercase;
		letter-spacing: 0.5px;
	}

	.control-btn:is(:disabled) {
		background: var(--sg-accent-active);
		cursor: not-allowed;
	}

	.control-btn:hover:not(:disabled) {
		background: var(--sg-accent-hover);
		transform: translateY(-1px);
	}

	.cancel-btn {
		background: var(--sg-text-muted);
	}

	.cancel-btn:hover {
		background: var(--sg-border-strong);
	}

	.hint {
		font-size: 0.95rem;
		color: var(--sg-text-muted);
		margin: 0;
	}

	.song-panels {
		display: grid;
		grid-template-columns: 0.3fr 1fr;
		gap: 1rem;
		min-height: 360px;
	}

	.song-panel {
		background: var(--ed-bg);
		border: 1px solid var(--ed-border);
		border-radius: 12px;
		padding: 1rem;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.panel-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.75rem;
		border-bottom: 1px solid var(--ed-border-subtle);
		padding-bottom: 0.75rem;
	}

	.filter-row {
		display: flex;
		padding: 0 0.25rem;
	}

	.panel-header h3 {
		margin: 0;
		font-size: 1.05rem;
	}

	.panel-count {
		font-size: 0.9rem;
		color: var(--ed-text-muted);
	}

	.song-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		min-height: 180px;
	}

	.song-row {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: center;
		gap: 0.75rem;
		padding: 0.9rem 1rem;
		background: var(--ed-bg-alt);
		border: 1px solid var(--ed-border-subtle);
		border-radius: 10px;
		transition: background 0.2s, border-color 0.2s;
		position: relative;
	}

	.song-row:hover {
		background: var(--ed-bg-hover);
	}

	.song-row.drag-over {
		border-color: var(--ed-accent);
		background: var(--ed-accent-soft);
	}

	.song-row.drag-over.drag-above::before {
		content: '';
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		height: 2px;
		background: var(--ed-accent);
		border-radius: 1px;
	}

	.song-row.drag-over.drag-below::after {
		content: '';
		position: absolute;
		bottom: 0;
		left: 0;
		right: 0;
		height: 2px;
		background: var(--ed-accent);
		border-radius: 1px;
	}

	.available-panel .song-row {
		cursor: default;
	}

	.right-row {
		cursor: grab;
		padding: 0.6rem 0.8rem;
		grid-template-columns: auto 1fr auto;
	}

	.song-drag-handle {
		width: 24px;
		height: 24px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		font-size: 0.8rem;
		color: var(--ed-text-muted);
		border: 1px solid var(--ed-border);
		border-radius: 50%;
		background: var(--ed-bg);
	}

	.song-details {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}

	.song-title {
		font-weight: 600;
		color: var(--ed-heading);
	}

	.song-meta {
		font-size: 0.85rem;
		color: var(--ed-text-muted);
	}

	.empty-state,
	.status-box {
		padding: 1rem;
		border-radius: 10px;
		background: var(--ed-bg-alt);
		color: var(--ed-text-muted);
	}

	.status-box.error {
		background: var(--ed-danger-bg);
		color: var(--ed-danger-strong);
	}

	.btn-small {
		padding: 0.3rem 0.5rem;
		font-size: 0.8rem;
		border: 1px solid var(--ed-border);
		border-radius: 6px;
		background: var(--ed-accent-soft);
		color: var(--ed-accent);
		cursor: pointer;
		transition: background 0.2s, transform 0.2s;
		min-width: 32px;
		height: 32px;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.btn-small:hover {
		background: var(--ed-accent-soft);
	}

	.btn-add {
		border-color: var(--ed-accent);
		background: var(--ed-accent-soft);
		color: var(--ed-accent);
	}

	.btn-remove {
		border-color: var(--ed-danger);
		background: var(--ed-danger-bg);
		color: var(--ed-danger-strong);
	}

	@media (max-width: 900px) {
		.song-panels {
			grid-template-columns: 1fr;
		}
	}
</style>
