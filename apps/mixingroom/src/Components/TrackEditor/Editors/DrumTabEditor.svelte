<!--
@component
Drum-tab track editor. Decodes the compact pattern, renders the lane grid with the shared song clock,
and lets the user replace the pattern by importing a new source file.
-->
<script lang="ts">
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import { getFilesetDataByVersion, uploadFilesetData } from '@shared/services/syncuprocks/musician/Api';
	import {
		DRUM_PATTERN_CONTENT_TYPE,
		DRUM_PATTERN_FILE_EXTENSION,
		DRUM_LANES,
		DrumEventFlag,
		DrumLane,
		buildDrumBars,
		decodeDrumPattern,
		encodeDrumPattern,
		type DrumHit,
		type DrumLaneId,
		type DrumPattern,
		type DrumSection
	} from '@shared/parsers/tracks/DrumTabPattern';
	import {
		DRUM_IMPORT_ACCEPT,
		DRUM_IMPORTER_VERSION,
		importDrumTabFile
	} from '@shared/parsers/tracks/DrumTabImport';
	import { readDrumTabConfiguration, writeDrumTabConfiguration } from '@shared/parsers/tracks/DrumTabTrack';
	import {
		barNumberAtTick,
		emptyDrumAlignment,
		nearestBeatTick,
		readDrumAlignment,
		songMsToTick,
		tickToSongMs,
		writeDrumAlignment,
		type DrumAlignment
	} from '@shared/parsers/tracks/DrumAlignment';
	import type { MarkerCueTrack } from '@shared/parsers/tracks/MarkerCueTrack';
	import { songPlayback } from '@/Stores/SongPlayback.svelte';
	import { toast } from '@shared/ui/stores/Toasts.svelte';
	import { untrack } from 'svelte';
	import DrumGlyph from './DrumGlyph.svelte';
	import DrumSyncPanel from './DrumSyncPanel.svelte';

	interface Props {
		track: Track;
		cueTrack?: MarkerCueTrack;
		onsavetrack?: (track: Track) => Promise<boolean>;
		onchange?: (track: Track, fields: [string]) => void;
	}

	let { track = $bindable(), cueTrack, onsavetrack, onchange }: Props = $props();

	const DISPLAY_SCALE = 0.7;
	const CELL_WIDTH = Math.round(64 * DISPLAY_SCALE);
	const BEAT_WIDTH = CELL_WIDTH * 4;
	const BAR_WIDTH = CELL_WIDTH * 16;
	const ROW_HEIGHT = Math.round(38 * DISPLAY_SCALE);
	const GLYPH_SIZE = Math.round(24 * DISPLAY_SCALE);
	const BAR_RULER_HEIGHT = Math.round(30 * DISPLAY_SCALE);
	const SECTION_ROW_HEIGHT = Math.round(26 * DISPLAY_SCALE);
	const LANE_LABEL_WIDTH = Math.round(50 * DISPLAY_SCALE);
	const VISIBLE_BUFFER = BAR_WIDTH;

	let pattern = $state<DrumPattern | null>(null);
	let loading = $state(false);
	let error = $state<string | null>(null);
	let replaceBusy = $state(false);
	let replaceMessage = $state<string | null>(null);
	let scrollEl = $state<HTMLDivElement | null>(null);
	let viewportWidth = $state(800);
	let scrollLeft = $state(0);
	let pendingInitialScroll = $state(false);
	let loadRequest = 0;
	let hideEmptyLanes = $state(true);
	let selectedTick = $state<number | null>(null);
	const selectedBar = $derived(pattern && selectedTick !== null ? barNumberAtTick(pattern, selectedTick) : null);

	const configuration = $derived(readDrumTabConfiguration(track.configuration));
	const alignmentRead = $derived(readDrumAlignment(track.configuration));
	const alignment = $derived(alignmentRead.alignment);
	const cues = $derived(cueTrack?.markers ?? []);
	const bars = $derived(pattern ? buildDrumBars(pattern) : []);
	const activeLaneIds = $derived.by(() => new Set((pattern?.hits ?? []).map((hit) => hit.lane)));
	const displayLanes = $derived(
		!pattern || !hideEmptyLanes
			? DRUM_LANES
			: DRUM_LANES.filter((lane) => activeLaneIds.has(lane.id))
	);
	const trackWidth = $derived.by(() => {
		if (!pattern || bars.length === 0) return 0;
		return xForTick(bars[bars.length - 1].endTick) + CELL_WIDTH;
	});
	const endTick = $derived.by(() => (pattern && bars.length > 0 ? bars[bars.length - 1].endTick : 0));
	const firstHitBar = $derived.by(() => {
		const hit = pattern?.hits[0];
		if (!hit) return null;
		const bar = bars.find((candidate) => hit.tick >= candidate.startTick && hit.tick < candidate.endTick);
		return bar ? bar.index + 1 : null;
	});
	const currentTick = $derived(
		pattern
			? Math.min(songMsToTick(pattern, alignment, songPlayback.positionMs), endTick)
			: 0
	);
	const playheadX = $derived(xForTick(Math.min(currentTick, endTick)));
	const visibleStartX = $derived(Math.max(0, scrollLeft - VISIBLE_BUFFER));
	const visibleEndX = $derived(scrollLeft + viewportWidth + VISIBLE_BUFFER);
	const visibleBars = $derived(bars.filter((bar) => xForTick(bar.endTick) >= visibleStartX && xForTick(bar.startTick) <= visibleEndX));
	const visibleSections = $derived(
		pattern
			? pattern.sections.filter((section) => {
					const x = xForTick(section.tick);
					return x >= visibleStartX && x <= visibleEndX;
				})
			: []
	);
	const hasSections = $derived((pattern?.sections.length ?? 0) > 0);
	const activeSectionTick = $derived.by(() => {
		if (!pattern) return null;

		let active: number | null = null;
		for (const section of pattern.sections) {
			if (section.tick > currentTick) break;
			active = section.tick;
		}
		return active;
	});
	const rulerHeight = $derived(BAR_RULER_HEIGHT + (hasSections ? SECTION_ROW_HEIGHT : 0));
	const visibleCues = $derived.by(() => {
		const current = pattern;
		if (!current) return [];

		return cues
			.map((cue) => ({
				...cue,
				x: xForTick(Math.min(songMsToTick(current, alignment, cue.timeMs), endTick))
			}))
			.filter((cue) => cue.x >= visibleStartX && cue.x <= visibleEndX);
	});
	const visibleAccents = $derived.by(() => {
		if (!pattern) return [];

		const ticks = new Set<number>();
		for (const hit of pattern.hits) {
			if ((hit.flags & DrumEventFlag.Accent) !== 0) ticks.add(hit.tick);
		}

		return [...ticks]
			.sort((left, right) => left - right)
			.map((tick) => xForTick(tick))
			.filter((x) => x >= visibleStartX && x <= visibleEndX);
	});
	const visibleByLane = $derived.by(() => {
		const byLane = new Map<DrumLaneId, { hit: DrumHit; x: number }[]>();
		for (const lane of DRUM_LANES) byLane.set(lane.id, []);
		if (!pattern) return byLane;

		for (const hit of pattern.hits) {
			const x = xForTick(hit.tick);
			if (x < visibleStartX) continue;
			if (x > visibleEndX) break;
			byLane.get(hit.lane)?.push({ hit, x });
		}
		return byLane;
	});

	$effect(() => {
		const filesetId = track.fileSetId;
		const version = track.versionNumber;
		untrack(() => {
			loadRequest += 1;
			if (!filesetId) {
				pattern = null;
				error = null;
				loading = false;
				return;
			}
			void loadPattern(filesetId, version, loadRequest);
		});
	});

	$effect(() => {
		const element = scrollEl;
		if (!element) return;

		const update = () => {
			viewportWidth = element.clientWidth;
			scrollLeft = element.scrollLeft;
		};
		update();

		const observer = new ResizeObserver(update);
		observer.observe(element);
		return () => observer.disconnect();
	});

	// Songs often have an intro before the drums; leave a bar of context rather than an empty grid.
	$effect(() => {
		const element = scrollEl;
		const current = pattern;
		if (!element || !current || !pendingInitialScroll) return;

		pendingInitialScroll = false;
		const firstHit = current.hits[0];
		if (!firstHit) return;

		const x = xForTick(firstHit.tick);
		const width = element.clientWidth || 800;
		if (x > width - BAR_WIDTH) {
			element.scrollLeft = Math.max(0, x - BAR_WIDTH);
			scrollLeft = element.scrollLeft;
		}
	});

	// Keep the current tick at the fixed playhead on the left edge.
	$effect(() => {
		const element = scrollEl;
		const x = playheadX;
		if (!element || !songPlayback.isPlaying || element.clientWidth <= 0) return;
		element.scrollLeft = Math.max(0, x);
	});

	function xForTick(tick: number): number {
		return pattern ? Math.round((tick / (pattern.ppq / 4)) * CELL_WIDTH) : 0;
	}

	function sectionPlaybackMs(section: DrumSection): number {
		return pattern ? tickToSongMs(pattern, alignment, section.tick) : 0;
	}

	function barStartTick(barNumber: number): number {
		return bars[Math.min(Math.max(barNumber, 1), bars.length) - 1]?.startTick ?? 0;
	}

	/**
	 * Clicking the grid picks the bar under the cursor and auditions it from its downbeat.
	 * Alt/Shift picks the nearest beat instead, for a key point that is not on a downbeat.
	 */
	function handleGridClick(event: MouseEvent) {
		const current = pattern;
		if (!current) return;
		if ((event.target as HTMLElement | null)?.closest('button')) return;

		const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
		const clicked = Math.max(0, ((event.clientX - rect.left) / CELL_WIDTH) * (current.ppq / 4));
		const tick = event.altKey || event.shiftKey
			? nearestBeatTick(current, clicked)
			: barStartTick(barNumberAtTick(current, clicked));

		selectedTick = tick;
		songPlayback.seek(tickToSongMs(current, alignment, tick));
	}

	function updateAlignment(next: DrumAlignment) {
		track.configuration = writeDrumAlignment(track.configuration, next);
		onchange?.(track, ['configuration']);
	}

	function jumpToSection(section: DrumSection) {
		if (!pattern) return;

		songPlayback.seek(sectionPlaybackMs(section));

		const element = scrollEl;
		if (!element) return;

		element.scrollLeft = Math.max(0, xForTick(section.tick) - CELL_WIDTH);
		scrollLeft = element.scrollLeft;
	}

	function isCymbalLane(lane: DrumLaneId): boolean {
		return lane === DrumLane.HiHat || lane === DrumLane.Crash1 || lane === DrumLane.Crash2;
	}

	function laneColor(lane: DrumLaneId): string {
		switch (lane) {
			case DrumLane.HiHat: return '#67e8f9';
			case DrumLane.Crash1: return '#fbbf24';
			case DrumLane.Crash2: return '#f59e0b';
			case DrumLane.Tom1:
			case DrumLane.Tom2:
			case DrumLane.Tom3:
			case DrumLane.Tom4: return '#a78bfa';
			case DrumLane.Snare: return '#f472b6';
			default: return '#38bdf8';
		}
	}

	async function loadPattern(filesetId: number, version: number | undefined, request: number) {
		loading = true;
		error = null;

		try {
			const response = await getFilesetDataByVersion(filesetId, version);
			if (request !== loadRequest) return;
			if (!response.ok) {
				error = response.error.message;
				pattern = null;
				return;
			}

			const bytes = new Uint8Array(await response.value.arrayBuffer());
			if (request !== loadRequest) return;
			const decoded = decodeDrumPattern(bytes);
			if (!decoded.ok) {
				error = decoded.error;
				pattern = null;
				return;
			}

			pattern = decoded.pattern;
			pendingInitialScroll = true;
		} catch (loadError) {
			if (request !== loadRequest) return;
			error = loadError instanceof Error ? loadError.message : 'The drum pattern could not be loaded.';
			pattern = null;
		} finally {
			if (request === loadRequest) loading = false;
		}
	}

	async function handleReplaceFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0] ?? null;
		input.value = '';
		if (!file) return;

		replaceBusy = true;
		replaceMessage = null;

		try {
			const imported = await importDrumTabFile(file);
			if (!imported.ok) {
				toast.error(`Could not import "${file.name}"`, imported.error);
				return;
			}

			const selected = imported.value.tracks[0];
			if (!selected) {
				toast.error('The drum file did not contain a percussion track.');
				return;
			}

			const bytes = encodeDrumPattern(selected.pattern);
			const sourceName = file.name.replace(/\.[^.]+$/u, '') || 'drum-pattern';

			const upload = await uploadFilesetData(
				track,
				new Blob([bytes], { type: DRUM_PATTERN_CONTENT_TYPE }),
				{ fileName: `${sourceName}${DRUM_PATTERN_FILE_EXTENSION}` }
			);

			if (!upload.ok) {
				toast.error('The new drum pattern was not uploaded.', upload.error.message);
				return;
			}

			track.fileSetId = upload.value.filesetId;
			track.versionNumber = upload.value.versionNumber;
			track.fileSizeBytes = bytes.length;
			// Anchors refer to the previous pattern's ticks, so a replacement starts unwarped.
			track.configuration = writeDrumAlignment(
				writeDrumTabConfiguration(track.configuration, {
					patternSource: imported.value.sourceExtension,
					patternImporterVersion: DRUM_IMPORTER_VERSION,
					patternSourceName: imported.value.sourceName
				}),
				emptyDrumAlignment()
			);

			if (onsavetrack && !await onsavetrack(track)) {
				toast.error('The new drum pattern was uploaded, but the track settings were not saved.');
				return;
			}

			loadRequest += 1;
			pattern = selected.pattern;
			pendingInitialScroll = true;
			replaceMessage = `Loaded ${selected.pattern.barCount} bars from "${selected.name}".`;
			toast.success(`Drum tab for "${track.name}" replaced`);
		} catch (replaceError) {
			toast.error(
				`Could not replace the drum tab for "${track.name}"`,
				replaceError instanceof Error ? replaceError.message : 'The drum pattern was not saved.'
			);
		} finally {
			replaceBusy = false;
		}
	}
</script>

<div class="drum-editor">
	<div class="drum-toolbar">
		<div class="drum-summary">
			{#if pattern}
				<strong>{pattern.barCount} bars</strong>
				<span>{pattern.hits.length} hits</span>
				<span>{pattern.tempos[0]?.bpm ?? 120} BPM</span>
				<span>{pattern.meters[0]?.numerator ?? 4}/{pattern.meters[0]?.denominator ?? 4}</span>
				{#if firstHitBar && firstHitBar > 1}
					<span>first hit bar {firstHitBar}</span>
				{/if}
			{:else}
				<span>No pattern loaded</span>
			{/if}
			{#if configuration.patternSourceName}
				<span class="source-name" title={configuration.patternSourceName}>{configuration.patternSourceName}</span>
			{/if}
		</div>
		<div class="drum-actions">
			<label class="lane-toggle">
				<input type="checkbox" bind:checked={hideEmptyLanes} />
				Hide empty lanes
			</label>
			<details class="legend">
				<summary class="btn-legend">Legend</summary>
				<div class="legend-panel">
					<strong>Drum tab</strong>
					<div class="legend-row"><span class="legend-symbol" style="--hit-color: #67e8f9"><DrumGlyph cymbal /></span> Hi-hat / cymbal</div>
					<div class="legend-row"><span class="legend-symbol" style="--hit-color: #fb7185"><DrumGlyph cymbal={false} /></span> Drum</div>
					<div class="legend-row"><span class="legend-symbol accent" style="--hit-color: #67e8f9"><DrumGlyph cymbal /></span> Accent (chevron above, stronger color)</div>
					<div class="legend-row"><span class="legend-symbol ghost" style="--hit-color: #67e8f9"><DrumGlyph cymbal /></span> Ghost (faded)</div>
					<div class="legend-row"><span class="legend-symbol" style="--hit-color: #67e8f9"><DrumGlyph cymbal open /></span> Open hi-hat (split cymbals)</div>
					<div class="legend-row"><span class="legend-symbol" style="--hit-color: #67e8f9"><DrumGlyph cymbal half /></span> Half-open hi-hat (flat oval)</div>
					<div class="legend-lanes">C1 / C2 crash · T1–T4 toms · SN snare · BD bass drum</div>
				</div>
			</details>
			<label class="btn-import {replaceBusy ? 'busy' : ''}">
				{replaceBusy ? 'Importing…' : 'Replace pattern…'}
				<input type="file" accept={DRUM_IMPORT_ACCEPT} disabled={replaceBusy} onchange={handleReplaceFile} />
			</label>
		</div>
	</div>

	{#if replaceMessage}
		<div class="drum-note">{replaceMessage}</div>
	{/if}

	{#if alignmentRead.issues.length > 0}
		<div class="drum-note warn">Alignment ignored: {alignmentRead.issues.join(' ')}</div>
	{/if}

	{#if loading}
		<div class="drum-state">Loading drum pattern…</div>
	{:else if error}
		<div class="drum-state error">Could not load the drum pattern: {error}</div>
	{:else if !pattern}
		<div class="drum-state">
			No drum pattern has been uploaded. Use <strong>Replace pattern…</strong> to import a Guitar Pro or MusicXML file.
		</div>
	{:else}
		<div
			class="drum-body"
			style="--display-scale: {DISPLAY_SCALE}; --ruler-height: {rulerHeight}px; --section-row-height: {hasSections ? SECTION_ROW_HEIGHT : 0}px; --glyph-size: {GLYPH_SIZE}px; --lane-label-width: {LANE_LABEL_WIDTH}px"
		>
			<div class="lane-labels">
				<div class="lane-label ruler-spacer">Bar</div>
				{#each displayLanes as lane}
					<div class="lane-label" style="height: {ROW_HEIGHT}px" title={lane.name}>{lane.code}</div>
				{/each}
			</div>

			<div class="drum-viewport">
				<div class="drum-scroll" bind:this={scrollEl} onscroll={(event) => (scrollLeft = event.currentTarget.scrollLeft)}>
					<div
						class="drum-track"
						style="width: {trackWidth}px; --cell-width: {CELL_WIDTH}px; --beat-width: {BEAT_WIDTH}px; --row-height: {ROW_HEIGHT}px"
						role="presentation"
						onclick={handleGridClick}
					>
					<div class="ruler">
						{#each visibleSections as section}
							<button
								type="button"
								class="section-label {section.tick === activeSectionTick ? 'active' : ''}"
								style="left: {xForTick(section.tick)}px"
								title={`Jump playback to ${section.name}`}
								onclick={() => jumpToSection(section)}
							>
								{section.name}
							</button>
						{/each}
						{#each visibleBars as bar}
							<div
								class="bar-label"
								style="left: {xForTick(bar.startTick)}px; width: {Math.max(CELL_WIDTH, xForTick(bar.endTick) - xForTick(bar.startTick))}px"
							>
								{bar.index + 1}
							</div>
						{/each}
						{#each visibleAccents as accentX}
							<span class="accent-mark" style="left: {accentX}px" aria-hidden="true">
								<svg viewBox="0 0 12 8"><path d="M1.5 6.5 6 1.5 10.5 6.5" /></svg>
							</span>
						{/each}
					</div>

					{#each displayLanes as lane}
						<div class="lane-row">
							{#each visibleByLane.get(lane.id) ?? [] as item}
								<span
									class="hit {(item.hit.flags & DrumEventFlag.Accent) !== 0 ? 'accent' : ''} {(item.hit.flags & DrumEventFlag.Ghost) !== 0 ? 'ghost' : ''}"
									style="left: {item.x}px; --hit-color: {laneColor(lane.id)}"
									title={`${lane.name} · ${Math.round(tickToSongMs(pattern, alignment, item.hit.tick))} ms · velocity ${item.hit.velocity}`}
								>
									<DrumGlyph
										cymbal={isCymbalLane(lane.id)}
										open={(item.hit.flags & DrumEventFlag.Open) !== 0}
										half={(item.hit.flags & DrumEventFlag.HalfOpen) !== 0}
									/>
								</span>
							{/each}
						</div>
					{/each}

					<div class="bar-lines" aria-hidden="true">
						{#each visibleBars as bar}
							<div class="bar-line" style="left: {xForTick(bar.startTick)}px"></div>
						{/each}
					</div>

					{#if selectedBar !== null && bars[selectedBar - 1]}
						<div
							class="selected-bar"
							style="left: {xForTick(bars[selectedBar - 1].startTick)}px; width: {Math.max(CELL_WIDTH, xForTick(bars[selectedBar - 1].endTick) - xForTick(bars[selectedBar - 1].startTick))}px"
						></div>
					{/if}

					{#if selectedTick !== null && selectedBar !== null && selectedTick !== bars[selectedBar - 1]?.startTick}
						<div class="selected-beat" style="left: {xForTick(selectedTick)}px"></div>
					{/if}

					{#if visibleCues.length > 0}
						<div class="cue-marks" aria-hidden="true">
							{#each visibleCues as cue (cue.id)}
								<div class="cue-mark" style="left: {cue.x}px; --cue-color: {cue.color}"></div>
							{/each}
						</div>
					{/if}

					</div>
				</div>
				{#if songPlayback.isPlaying}
					<div class="playhead" aria-hidden="true"></div>
				{/if}
			</div>
		</div>
		<DrumSyncPanel
			{pattern}
			{bars}
			{alignment}
			{cues}
			positionMs={songPlayback.positionMs}
			{selectedTick}
			onselecttick={(tick) => (selectedTick = tick)}
			onchange={updateAlignment}
			onseek={(timeMs) => songPlayback.seek(timeMs)}
		/>

		{#if pattern.sections.length > 0}
			<div class="section-actions" role="group" aria-label="Jump to section">
				<span class="section-actions-label">Sections</span>
				{#each pattern.sections as section (section.tick + ':' + section.name)}
					<button
						type="button"
						class="section-action {section.tick === activeSectionTick ? 'active' : ''}"
						aria-current={section.tick === activeSectionTick ? 'true' : undefined}
						onclick={() => jumpToSection(section)}
						title={`Jump playback to ${section.name}`}
					>
						{section.name}
					</button>
				{/each}
			</div>
		{/if}
	{/if}
</div>

<style>
	.drum-editor {
		display: flex;
		flex-direction: column;
		gap: 10px;
		min-height: 0;
	}

	.drum-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
	}

	.drum-summary {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
		color: var(--ed-text-muted);
		font-size: 12px;
	}

	.drum-summary strong {
		color: var(--ed-text);
	}

	.source-name {
		max-width: 28ch;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		color: var(--ed-text-faint);
	}

	.drum-actions {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.lane-toggle {
		display: flex;
		align-items: center;
		gap: 5px;
		color: var(--ed-text-muted);
		font-size: 12px;
		cursor: pointer;
		user-select: none;
	}

	.lane-toggle input {
		margin: 0;
		accent-color: var(--ed-accent);
	}

	.legend {
		position: relative;
	}

	.btn-legend {
		list-style: none;
		padding: 6px 12px;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		background: var(--ed-bg-sunken);
		color: var(--ed-text);
		font-size: 12px;
		cursor: pointer;
		user-select: none;
	}

	.btn-legend::-webkit-details-marker {
		display: none;
	}

	.btn-legend:hover,
	.legend[open] .btn-legend {
		border-color: var(--ed-accent);
		color: var(--ed-accent);
	}

	.legend-panel {
		position: absolute;
		top: calc(100% + 6px);
		right: 0;
		z-index: 20;
		display: grid;
		gap: 6px;
		width: 270px;
		padding: 12px;
		border: 1px solid var(--ed-border);
		border-radius: 6px;
		background: var(--ed-bg);
		color: var(--ed-text);
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
		font-size: 12px;
	}

	.legend-row {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.legend-symbol {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 24px;
		height: 24px;
		color: var(--ed-text);
		color: color-mix(in srgb, var(--hit-color) 20%, var(--ed-text));
	}

	.legend-symbol.accent {
		color: color-mix(in srgb, var(--hit-color) 65%, var(--ed-text));
	}

	.legend-symbol.ghost {
		opacity: 0.55;
	}

	.legend-lanes {
		margin-top: 4px;
		padding-top: 8px;
		border-top: 1px solid var(--ed-border-subtle);
		color: var(--ed-text-muted);
		line-height: 1.5;
	}

	.btn-import {
		position: relative;
		padding: 6px 12px;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		background: var(--ed-bg-sunken);
		color: var(--ed-text);
		font-size: 12px;
		cursor: pointer;
	}

	.btn-import:hover:not(.busy) {
		border-color: var(--ed-accent);
		color: var(--ed-accent);
	}

	.btn-import.busy {
		opacity: 0.6;
		cursor: progress;
	}

	.btn-import input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: inherit;
	}

	.drum-note.warn {
		color: var(--ed-warning);
	}

	.drum-note {
		color: var(--ed-text-muted);
		font-size: 12px;
	}

	.drum-state {
		padding: 22px;
		border: 1px dashed var(--ed-border);
		border-radius: 6px;
		color: var(--ed-text-muted);
		font-size: 13px;
	}

	.drum-state.error {
		color: var(--ed-danger, #f87171);
	}

	.drum-body {
		--lane-line-width: 2px;
		--scrollbar-height: 14px;
		display: flex;
		min-width: 0;
		border: 1px solid var(--ed-border);
		border-radius: 6px;
		overflow: hidden;
		background: var(--ed-bg-sunken);
	}

	.section-actions {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 6px;
	}

	.section-actions-label {
		color: var(--ed-text-faint);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.06em;
		text-transform: uppercase;
	}

	.section-action {
		padding: 4px 9px;
		border: 1px solid var(--ed-border);
		border-radius: 999px;
		background: var(--ed-bg-sunken);
		color: var(--ed-text);
		font: inherit;
		font-size: 12px;
		font-weight: 600;
		line-height: 1.2;
		cursor: pointer;
	}

	.section-action.active {
		border-color: var(--ed-accent);
		background: color-mix(in srgb, var(--ed-accent) 14%, var(--ed-bg-sunken));
		color: var(--ed-accent);
	}

	.section-action:hover {
		border-color: var(--ed-accent);
		color: var(--ed-accent);
	}

	.section-action:focus-visible {
		outline: 2px solid var(--ed-accent);
		outline-offset: 1px;
	}

	.lane-labels {
		flex: 0 0 var(--lane-label-width);
		padding-bottom: var(--scrollbar-height);
		border-right: 1px solid var(--ed-border);
		background: var(--ed-bg-alt);
	}

	.lane-label {
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--ed-text-muted);
		font-size: 11px;
		font-weight: 700;
		letter-spacing: 0.04em;
		border-bottom: 1px solid var(--ed-border-subtle);
	}

	.lane-label:not(.ruler-spacer) {
		border-bottom-width: var(--lane-line-width);
	}

	.ruler-spacer {
		height: var(--ruler-height);
		font-size: max(8px, calc(9px * var(--display-scale)));
	}

	.drum-viewport {
		position: relative;
		display: flex;
		flex: 1;
		min-width: 0;
	}

	.drum-scroll {
		flex: 1;
		min-width: 0;
		padding-bottom: var(--scrollbar-height);
		overflow-x: auto;
		overflow-y: hidden;
		scrollbar-width: auto;
		scrollbar-color: var(--ed-text-faint) var(--ed-bg-sunken);
		scroll-behavior: auto;
		overflow-anchor: none;
	}

	.playhead {
		position: absolute;
		top: var(--ruler-height);
		bottom: 0;
		left: 0;
		width: 10px;
		border-radius: 0 3px 3px 0;
		background: color-mix(in srgb, var(--ed-accent) 32%, transparent);
		pointer-events: none;
	}

	.drum-track {
		position: relative;
	}

	.ruler {
		position: relative;
		height: var(--ruler-height);
		border-bottom: 1px solid var(--ed-border);
		background: var(--ed-bg-alt);
	}

	.section-label.active {
		color: var(--ed-accent);
	}

	.section-label {
		position: absolute;
		top: 0;
		box-sizing: border-box;
		height: var(--section-row-height);
		padding: 0 5px 0 3px;
		appearance: none;
		border: 0;
		border-left: 2px solid var(--ed-accent);
		border-radius: 0;
		background: var(--ed-bg-alt);
		color: var(--ed-text);
		font-family: inherit;
		font-size: max(12px, calc(13px * var(--display-scale)));
		font-weight: 700;
		line-height: var(--section-row-height);
		text-align: left;
		white-space: nowrap;
		cursor: pointer;
	}

	.section-label:hover {
		color: var(--ed-accent);
	}

	.section-label:focus-visible {
		outline: 2px solid var(--ed-accent);
		outline-offset: -2px;
	}

	.bar-label {
		position: absolute;
		top: var(--section-row-height);
		bottom: 0;
		padding-left: calc(4px * var(--display-scale));
		border-left: 1px solid var(--ed-border);
		color: var(--ed-text-faint);
		font-size: max(8px, calc(9px * var(--display-scale)));
		line-height: calc(var(--ruler-height) - var(--section-row-height));
	}

	.lane-row {
		position: relative;
		height: var(--row-height);
		border-bottom: var(--lane-line-width) solid var(--ed-border-subtle);
		background-image:
			repeating-linear-gradient(to right, transparent 0, transparent calc(var(--beat-width) - 1px), var(--ed-border) calc(var(--beat-width) - 1px), var(--ed-border) var(--beat-width)),
			repeating-linear-gradient(to right, transparent 0, transparent calc(var(--cell-width) - 1px), var(--ed-border-subtle) calc(var(--cell-width) - 1px), var(--ed-border-subtle) var(--cell-width));
		background-image:
			repeating-linear-gradient(to right, transparent 0, transparent calc(var(--beat-width) - 1px), color-mix(in srgb, var(--ed-text) 28%, transparent) calc(var(--beat-width) - 1px), color-mix(in srgb, var(--ed-text) 28%, transparent) var(--beat-width)),
			repeating-linear-gradient(to right, transparent 0, transparent calc(var(--cell-width) - 1px), color-mix(in srgb, var(--ed-text) 12%, transparent) calc(var(--cell-width) - 1px), color-mix(in srgb, var(--ed-text) 12%, transparent) var(--cell-width));
	}

	.hit {
		position: absolute;
		top: 0;
		bottom: 0;
		display: flex;
		align-items: center;
		justify-content: flex-start;
		width: var(--cell-width);
		padding: calc(4px * var(--display-scale)) 0 0 1px;
		box-sizing: border-box;
		user-select: none;
		color: var(--ed-text);
		color: color-mix(in srgb, var(--hit-color) 20%, var(--ed-text));
	}

	.hit.accent {
		color: color-mix(in srgb, var(--hit-color) 65%, var(--ed-text));
	}

	.hit.ghost {
		opacity: 0.55;
	}

	.accent-mark {
		position: absolute;
		top: calc(var(--section-row-height) + 1px);
		width: var(--cell-width);
		padding-left: max(5px, calc(7px * var(--display-scale)));
		box-sizing: border-box;
		pointer-events: none;
		user-select: none;
		color: var(--ed-text);
	}

	.accent-mark svg {
		display: block;
		width: max(11px, calc(13px * var(--display-scale)));
		height: max(8px, calc(9px * var(--display-scale)));
		overflow: visible;
	}

	.accent-mark path {
		fill: none;
		stroke: currentColor;
		stroke-width: 2.4;
		stroke-linecap: round;
		stroke-linejoin: round;
		shape-rendering: geometricPrecision;
	}

	.bar-lines {
		position: absolute;
		top: var(--ruler-height);
		bottom: 0;
		left: 0;
		right: 0;
		pointer-events: none;
	}

	.bar-line {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 1px;
		background: var(--ed-border);
		background: color-mix(in srgb, var(--ed-text) 35%, transparent);
	}

	.drum-scroll::-webkit-scrollbar {
		height: var(--scrollbar-height);
	}

	.drum-scroll::-webkit-scrollbar-track {
		background: var(--ed-bg-sunken);
	}

	.drum-scroll::-webkit-scrollbar-thumb {
		background: var(--ed-text-faint);
		border: 3px solid var(--ed-bg-sunken);
		border-radius: 7px;
	}

	.drum-scroll::-webkit-scrollbar-thumb:hover {
		background: var(--ed-text-muted);
	}

	.selected-bar {
		position: absolute;
		top: var(--ruler-height);
		bottom: 0;
		background: color-mix(in srgb, var(--ed-accent) 12%, transparent);
		pointer-events: none;
	}

	.selected-beat {
		position: absolute;
		top: var(--ruler-height);
		bottom: 0;
		width: 2px;
		background: var(--ed-accent);
		pointer-events: none;
	}

	.cue-marks {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		right: 0;
		pointer-events: none;
	}

	.cue-mark {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 0;
		border-left: 1px dashed var(--cue-color, var(--ed-accent));
		opacity: 0.75;
	}
</style>
