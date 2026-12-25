<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { TrackType, type Track } from '@shared/services/syncuprocks/musician/Types';
	import { type MarkerCueTrack,
		MARKER_CUE_TRACK_FORMAT,
		parseMarkerCueConfiguration,
		serializeMarkerCueConfiguration,
		type CueMarker
	 } from '@shared/parsers/tracks/MarkerCueTrack';
	import { LogError, LogInfo, LogObject } from '@shared/services/Logger';
	import { songPlayback } from '@/Stores/SongPlayback.svelte';

	interface Props {
		primaryCueTrack: MarkerCueTrack | undefined;
		durationMilliseconds: number;
		showDetails?: boolean;
		oncreate?: (track: Omit<Track, 'songId' | 'fileSetId' | 'id' | 'createdAtMsUtc'>) => Promise<boolean> | boolean | void;
		onsave?: (track: Track) => Promise<boolean>;
	}

	// The song is the timeline: an audio track may start late or end early (offsets), so it must not define the
	// cue timeline's length. With no song duration the timeline stays disabled until one is set.
	let {
		primaryCueTrack,
		durationMilliseconds,
		showDetails = false,
		oncreate,
		onsave
	}: Props = $props();

	let markers = $derived.by(() => primaryCueTrack?.markers ?? []);

	const cueColors = [
		'#3366CC', '#E4572E', '#2A9D8F', '#8E5EA2', '#D4A017',
		'#3973AC', '#C44569', '#588157', '#7B6D8D', '#B5651D'
	];

	let error = $state<string | null>(null);
	let isSaving = $state(false);
	let hoveredCueName = $state('');
	let hoveredCuePosition = $state(0);
	let draggingMarkerId = $state<string | null>(null);
	let animationFrameId: number | undefined;
	let previousFrameTime: number | undefined;

	function getUniqueCueColor(): string {
		const usedColors = new Set(markers.map(marker => marker.color.toUpperCase()));
		const unusedPaletteColor = cueColors.find(color => !usedColors.has(color));
		if (unusedPaletteColor) return unusedPaletteColor;

		let color: string;
		do {
			color = `#${Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, '0').toUpperCase()}`;
		} while (usedColors.has(color));
		return color;
	}

	function stopPlayback() {
		songPlayback.audio?.pause();
		songPlayback.setPlaying(false);
		previousFrameTime = undefined;
		if (animationFrameId !== undefined) {
			cancelAnimationFrame(animationFrameId);
			animationFrameId = undefined;
		}
	}

	function advancePlayback(timestamp: number) {
		if (!songPlayback.isPlaying) return;
		if (previousFrameTime === undefined) previousFrameTime = timestamp;

		songPlayback.setPosition(
			Math.min(durationMilliseconds, songPlayback.positionMs + timestamp - previousFrameTime)
		);
		previousFrameTime = timestamp;

		if (songPlayback.positionMs >= durationMilliseconds) {
			stopPlayback();
			return;
		}
		animationFrameId = requestAnimationFrame(advancePlayback);
	}

	function togglePlayback() {
		// A registered audio element is the clock: play it instead of simulating.
		const audio = songPlayback.audio;
		if (audio) {
			if (audio.paused) void audio.play();
			else audio.pause();
			return;
		}

		if (songPlayback.isPlaying) {
			stopPlayback();
			return;
		}
		if (durationMilliseconds <= 0) return;
		if (songPlayback.positionMs >= durationMilliseconds) songPlayback.setPosition(0);
		songPlayback.setPlaying(true);
		previousFrameTime = undefined;
		animationFrameId = requestAnimationFrame(advancePlayback);
	}

	onDestroy(stopPlayback);

	// An audio track takes over the clock: drop the simulated frame loop when one registers.
	$effect(() => {
		if (!songPlayback.audio) return;

		previousFrameTime = undefined;
		if (animationFrameId !== undefined) {
			cancelAnimationFrame(animationFrameId);
			animationFrameId = undefined;
		}
	});

	$effect(() => {
		if (songPlayback.positionMs > durationMilliseconds) {
			songPlayback.setPosition(Math.max(0, durationMilliseconds));
		}
		if (durationMilliseconds <= 0 && songPlayback.isPlaying) stopPlayback();
	});

	const timelineSegments = $derived.by(() => {
		const scale = Math.max(durationMilliseconds, 1);
		if (markers.length === 0) {
			return [{ id: 'empty', left: 0, width: 100, name: '', color: '#DDE4EC' }];
		}

		const segments: { id: string; left: number; width: number; name: string; color: string }[] = [];
		const firstMarker = markers[0];
		if (firstMarker.timeMs > 0) {
			segments.push({
				id: 'before-first-cue',
				left: 0,
				width: firstMarker.timeMs / scale * 100,
				name: '',
				color: '#DDE4EC'
			});
		}

		for (let index = 0; index < markers.length; index += 1) {
			let nextIndex = index + 1;
			while (nextIndex < markers.length && markers[nextIndex].timeMs === markers[index].timeMs) {
				nextIndex += 1;
			}

			const marker = markers[nextIndex - 1];
			const endTime = markers[nextIndex]?.timeMs ?? durationMilliseconds;
			if (endTime > marker.timeMs) {
				segments.push({
					id: marker.id,
					left: marker.timeMs / scale * 100,
					width: (endTime - marker.timeMs) / scale * 100,
					name: marker.name,
					color: marker.color
				});
			}
			index = nextIndex - 1;
		}

		return segments;
	});

	function seekTo(milliseconds: number) {
		const clamped = Math.min(Math.max(0, milliseconds), Math.max(durationMilliseconds, 0));
		songPlayback.setPosition(clamped);

		const audio = songPlayback.audio;
		if (audio && Number.isFinite(clamped)) audio.currentTime = clamped / 1000;
	}

	function formatPosition(timeMs: number): string {
		const total = Math.max(0, timeMs);
		const minutes = Math.floor(total / 60000);
		const seconds = Math.floor((total % 60000) / 1000);
		const centiseconds = Math.floor((total % 1000) / 10);

		return `${minutes}:${String(seconds).padStart(2, '0')}.${String(centiseconds).padStart(2, '0')}`;
	}

	function formatTime(timeMs: number): string {
		const totalSeconds = Math.floor(Math.max(0, timeMs) / 1000);
		return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
	}

	function handleTimelinePointerMove(event: PointerEvent & { currentTarget: HTMLDivElement }) {
		if (durationMilliseconds <= 0) return;

		const bounds = event.currentTarget.getBoundingClientRect();
		const position = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
		const timeMs = position * durationMilliseconds;
		const segment = timelineSegments.find(candidate => {
			const start = candidate.left / 100 * durationMilliseconds;
			const end = (candidate.left + candidate.width) / 100 * durationMilliseconds;
			return timeMs >= start && timeMs < end;
		});

		hoveredCueName = segment?.name ?? '';
		hoveredCuePosition = position * 100;
	}

	function startMarkerDrag(event: PointerEvent & { currentTarget: HTMLButtonElement }, markerId: string) {
		event.preventDefault();
		stopPlayback();
		draggingMarkerId = markerId;
		event.currentTarget.setPointerCapture(event.pointerId);
	}

	function moveMarker(event: PointerEvent & { currentTarget: HTMLButtonElement }, markerId: string) {
		if (!primaryCueTrack || draggingMarkerId !== markerId || !event.currentTarget.hasPointerCapture(event.pointerId)) return;

		const timeline = event.currentTarget.closest('.timeline');
		if (!timeline || durationMilliseconds <= 0) return;

		const bounds = timeline.getBoundingClientRect();
		const position = Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width));
		const timeMs = Math.round(position * durationMilliseconds);
		const marker = primaryCueTrack?.markers.find(candidate => candidate.id === markerId);
		if (!marker || marker.timeMs === timeMs) return;

		// Mutate just the number in-place so the DOM element doesn't reorder mid-drag
		marker.timeMs = timeMs;
		primaryCueTrack.hasChanges = true;
		error = null;
	}

	function nudgeMarker(markerId: string, amount: number) {
		if (!primaryCueTrack) return;

		const marker = markers.find(candidate => candidate.id === markerId);
		if (!marker) return;

		const timeMs = Math.min(durationMilliseconds, Math.max(0, marker.timeMs + amount));
		if (timeMs === marker.timeMs) return;

		// TODO: Handle keyboard nudge
		//primaryCueTrack.markers.sort((a, b) => a.timeMs - b.timeMs);
		//markers.map(candidate => candidate.id === markerId ? { ...candidate, timeMs } : candidate)

		primaryCueTrack.hasChanges = true;
		error = null;
	}

	function handleMarkerKeydown(event: KeyboardEvent, markerId: string) {
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		event.preventDefault();
		const step = event.shiftKey ? 10000 : 1000;
		nudgeMarker(markerId, event.key === 'ArrowLeft' ? -step : step);
	}

	function endMarkerDrag() {
		if (draggingMarkerId && primaryCueTrack) {
			primaryCueTrack.markers.sort((a, b) => a.timeMs - b.timeMs)
		}
		draggingMarkerId = null;
	}
	
	async function createTrack(initialMarkers: CueMarker[]): Promise<boolean> {
		if (!oncreate) return false;
		try {
			const created = await oncreate({
				name: 'Cues',
				type: TrackType.Global,
				format: MARKER_CUE_TRACK_FORMAT,
				versionNumber: undefined,
				configuration: serializeMarkerCueConfiguration(initialMarkers)});

			if (created === false) {
				error = 'Unable to create the Marker/Cue track.';
				return false;
			}
			return true;
		} catch (createError) {
			error = createError instanceof Error ? createError.message : 'Unable to create the Marker/Cue track.';
			return false;
		}
	}

	async function addMarker() {
		const nextId = `${markers.length + 1}`;
		const marker: CueMarker = {
			id: nextId,
			timeMs: Math.round(songPlayback.positionMs),
			name: `Cue ${nextId}`,
			color: getUniqueCueColor()
		};

		if (!primaryCueTrack) {
			LogInfo('Creating new Marker/Cue track with initial cue');
			error = null;
			await createTrack([marker]);
			return;
		}		

		primaryCueTrack.markers.push(marker);
		primaryCueTrack.markers.sort((a, b) => a.timeMs - b.timeMs);
		primaryCueTrack.hasChanges = true;
		error = null;

		if (showDetails) {
			await tick();
			const row = document.getElementById(`marker-${marker.id}`);
			row?.scrollIntoView({ block: 'nearest' });
			row?.querySelector<HTMLInputElement>('input[type="text"]')?.focus();
		}
	}

	function discardChanges() {
		if (!primaryCueTrack) return;
		// Reset markers to the original configuration from the primary cue track
		const result = parseMarkerCueConfiguration(primaryCueTrack.configuration);
		if (!result.ok) {
			error = result.error;
			return;
		}

		const sorted = [...result.value.markers].sort((a, b) => a.timeMs - b.timeMs);
		primaryCueTrack.markers.splice(0, primaryCueTrack.markers.length, ...sorted);

		primaryCueTrack.hasChanges = false;
		error = null;
	}

	async function saveChanges() {
		if (!primaryCueTrack || !onsave || !primaryCueTrack.hasChanges) return;

		isSaving = true;
		error = null;
		try {

			const updatedTrack = {
				...primaryCueTrack,
				configuration: serializeMarkerCueConfiguration(markers)
			};

			//console.table(primaryCueTrack);
			//console.table(primaryCueTrack.markers);
			//console.table(updatedTrack);
			if (await onsave(updatedTrack)) {
				primaryCueTrack.hasChanges = false;
			} else {
				error = 'Unable to save Marker/Cue changes.';
			}
		} catch (saveError) {
			error = saveError instanceof Error ? saveError.message : 'Unable to save Marker/Cue changes.';
			LogError(`Error saving Marker/Cue track ${saveError}`);
		} finally {
			isSaving = false;
		}
	}
</script>

<section class="marker-cue-panel" aria-label="Song cue timeline">
	<div class="controls">
		<button
			type="button"
			class="play-button"
			disabled={durationMilliseconds <= 0}
			aria-label={songPlayback.isPlaying ? 'Pause playback' : 'Play'}
			aria-pressed={songPlayback.isPlaying}
			onclick={togglePlayback}
		>
			<span aria-hidden="true">{songPlayback.isPlaying ? 'Ⅱ' : '▶'}</span>
		</button>
		<output class="time-display" aria-live="off">
			{formatPosition(songPlayback.positionMs)} / {formatTime(durationMilliseconds)}
		</output>
		<button
			type="button"
			class="add-button"
			disabled={isSaving || (!primaryCueTrack && !oncreate)}
			aria-label={`Add cue at ${formatPosition(songPlayback.positionMs)}`}
			title={`Add cue at ${formatPosition(songPlayback.positionMs)}`}
			onclick={addMarker}
		>
			<span aria-hidden="true">+</span>
		</button>
		{#if primaryCueTrack?.hasChanges}
			<button type="button" class="text-button" disabled={isSaving} onclick={discardChanges}>Discard</button>
			<button
				type="button"
				class="save-button"
				disabled={!onsave || isSaving}
				onclick={saveChanges}
			>
				{isSaving ? 'Saving…' : 'Save'}
			</button>
		{/if}
	</div>

	<div
		role="group"
		aria-label="Cue timeline"
		class="timeline"
		class:disabled={durationMilliseconds <= 0}
		onpointermove={handleTimelinePointerMove}
		onpointerleave={() => {
			hoveredCueName = '';
		}}
	>
		<div class="segments" aria-hidden="true">
			{#each timelineSegments as segment (segment.id)}
				<div
					class="segment"
					title={segment.name}
					style={`left:${segment.left}%;width:${segment.width}%;--segment-color:${segment.color}`}
				>
					{#if segment.name}
						<span>{segment.name}</span>
					{/if}
				</div>
			{/each}
		</div>
		{#each markers as marker (marker.id)}
			<button
				type="button"
				class="cue-handle"
				style={`left:${Math.min(100, marker.timeMs / Math.max(durationMilliseconds, 1) * 100)}%;--cue-color:${marker.color}`}
				title={`${marker.name} at ${formatTime(marker.timeMs)}. Drag to move cue.`}
				aria-label={`Move cue ${marker.name}, currently at ${formatTime(marker.timeMs)}`}
				disabled={durationMilliseconds <= 0}
				onpointerdown={(event) => startMarkerDrag(event, marker.id)}
				onpointermove={(event) => moveMarker(event, marker.id)}
				onpointerup={endMarkerDrag}
				onpointercancel={endMarkerDrag}
				onlostpointercapture={endMarkerDrag}
				onkeydown={(event) => handleMarkerKeydown(event, marker.id)}
			>
				<span aria-hidden="true"></span>
			</button>
		{/each}
		{#if hoveredCueName}
			<span
				class="segment-tooltip"
				style={`left:${hoveredCuePosition}%`}
				role="tooltip"
				aria-hidden="true"
			>{hoveredCueName}</span>
		{/if}
		<span
			class="playhead"
			style={`left:${Math.min(100, songPlayback.positionMs / Math.max(durationMilliseconds, 1) * 100)}%`}
			aria-hidden="true"
		></span>
		<input
			class="seek-slider"
			type="range"
			min="0"
			max={Math.max(durationMilliseconds, 1)}
			step="1"
			value={songPlayback.positionMs}
			aria-label="Song position"
			disabled={durationMilliseconds <= 0}
			oninput={(event) => seekTo(event.currentTarget.valueAsNumber)}
		/>
	</div>
</section>

<style>
	.marker-cue-panel {
		display: grid;
		gap: 6px;
		flex: 0 0 auto;
		padding: 7px 12px 9px;
		border-bottom: 1px solid var(--ed-border);
		background: var(--ed-bg-alt);
	}

	.controls {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 30px;
	}

	button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-height: 28px;
		padding: 4px 9px;
		border: 1px solid var(--ed-border);
		border-radius: 5px;
		background: var(--ed-bg);
		color: var(--ed-text);
		cursor: pointer;
		font: inherit;
		font-size: 12px;
	}

	button:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.play-button {
		width: 30px;
		padding: 0;
		color: var(--ed-accent);
		font-size: 13px;
	}

	.time-display {
		min-width: 84px;
		color: var(--ed-text);
		font-variant-numeric: tabular-nums;
		font-size: 12px;
	}

	.add-button {
		width: 30px;
		padding: 0;
		border-color: var(--ed-accent);
		background: var(--ed-accent);
		color: white;
		font-size: 20px;
		line-height: 1;
	}

	.save-button {
		border-color: var(--ed-accent);
		background: var(--ed-accent);
		color: white;
	}

	.text-button {
		margin-left: auto;
	}

	.timeline {
		position: relative;
		height: 26px;
		margin: 0 7px;
		border-radius: 5px;
		touch-action: pan-y;
	}

	.segments {
		position: absolute;
		inset: 5px 0;
		overflow: hidden;
		border: 1px solid var(--ed-border);
		border-radius: 5px;
		background: var(--ed-bg-sunken);
	}

	.segment {
		position: absolute;
		top: 0;
		bottom: 0;
		display: flex;
		align-items: center;
		overflow: hidden;
		padding: 0 5px;
		border-right: 1px solid rgb(255 255 255 / 70%);
		background: var(--segment-color);
		color: white;
		font-size: 10px;
		font-weight: 600;
		white-space: nowrap;
	}

	.segment span {
		min-width: 0;
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.cue-handle {
		position: absolute;
		z-index: 4;
		top: 0;
		width: 12px;
		height: 26px;
		min-height: 0;
		padding: 0;
		border: 0;
		background: transparent;
		transform: translateX(-50%);
		cursor: ew-resize;
		touch-action: none;
	}

	.cue-handle span {
		display: block;
		width: 4px;
		height: 24px;
		margin: auto;
		border: 1px solid white;
		border-radius: 2px;
		background: var(--cue-color);
		box-shadow: 0 0 0 1px rgb(17 24 39 / 45%);
	}

	.cue-handle:hover span,
	.cue-handle:focus-visible span {
		width: 8px;
	}

	.playhead {
		position: absolute;
		z-index: 2;
		top: 0;
		bottom: 0;
		width: 2px;
		background: var(--ed-heading);
		transform: translateX(-1px);
		pointer-events: none;
	}

	.seek-slider {
		position: absolute;
		z-index: 3;
		inset: 0;
		width: 100%;
		height: 26px;
		margin: 0;
		appearance: none;
		background: transparent;
		cursor: pointer;
	}

	.segment-tooltip {
		position: absolute;
		z-index: 5;
		top: 100%;
		max-width: 160px;
		padding: 3px 6px;
		border-radius: 3px;
		background: var(--ed-text);
		color: white;
		font-size: 11px;
		line-height: 1.3;
		pointer-events: none;
		transform: translateX(-50%);
		white-space: nowrap;
	}

	.seek-slider::-webkit-slider-runnable-track {
		height: 26px;
		background: transparent;
	}

	.seek-slider::-moz-range-track {
		height: 26px;
		background: transparent;
	}

	.seek-slider::-webkit-slider-thumb {
		width: 14px;
		height: 14px;
		margin-top: 6px;
		appearance: none;
		border: 2px solid white;
		border-radius: 50%;
		background: var(--ed-heading);
		box-shadow: 0 0 0 1px var(--ed-heading);
	}

	.seek-slider::-moz-range-thumb {
		width: 10px;
		height: 10px;
		border: 2px solid white;
		border-radius: 50%;
		background: var(--ed-heading);
		box-shadow: 0 0 0 1px var(--ed-heading);
	}

	.timeline.disabled {
		opacity: 0.55;
	}

	.error {
		margin: 2px 0;
		color: var(--ed-danger);
		font-size: 12px;
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}

	@media (max-width: 700px) {
		.time-display {
			min-width: 72px;
			font-size: 11px;
		}

		.controls {
			gap: 5px;
		}
	}
</style>
