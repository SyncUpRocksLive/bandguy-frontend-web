<!--
@component
Live drum-tab view for the jam. Moving-track model: the pattern translates under a fixed
playhead anchor, Songsterr-style. Read-only; section headers come from the pattern's own
sections (cue/marker sync is future editor work).

Blur notes: all geometry is integer pixels (no fractional display scale), x positions are
rounded, bar lines use crispEdges. The mixing-room editor's 0.7 display scale produced
subpixel cell/glyph placement; this viewer avoids it entirely.
-->
<script lang="ts">
	import {
		DRUM_LANES,
		DrumEventFlag,
		DrumLane,
		buildDrumBars,
		type DrumHit,
		type DrumLaneId,
		type DrumPattern
	} from '@shared/parsers/tracks/DrumTabPattern';
	import {
		barBeatAtTick,
		emptyDrumAlignment,
		songMsToTick,
		tickToSongMs,
		type DrumAlignment
	} from '@shared/parsers/tracks/DrumAlignment';

	interface Props {
		pattern: DrumPattern;
		playbackTimeMs: number;
		playing: boolean;
		/** Stored on the drum track's configuration; absent means the pattern tempo map. */
		alignment?: DrumAlignment;
		onSeek?: (timeMs: number) => void;
	}

	let {
		pattern,
		playbackTimeMs,
		playing,
		alignment = emptyDrumAlignment(),
		onSeek
	}: Props = $props();

	const BEAT_WIDTH = 56;
	const ROW_HEIGHT = 34;
	const GLYPH_SIZE = 22;
	const RULER_HEIGHT = 54;
	const STRIP_HEIGHT = 26;
	const ANCHOR_PX = 10;
	const WINDOW_BUFFER_PX = BEAT_WIDTH * 4;

	let viewportEl = $state<HTMLDivElement | null>(null);
	let viewportWidth = $state(800);

	const bars = $derived(buildDrumBars(pattern));
	const endTick = $derived(bars.length > 0 ? bars[bars.length - 1].endTick : 0);
	const trackWidth = $derived(xForTick(endTick) + BEAT_WIDTH);

	const currentTick = $derived(Math.min(songMsToTick(pattern, alignment, playbackTimeMs), endTick));
	const offsetX = $derived(ANCHOR_PX - xForTick(currentTick));
	const currentPosition = $derived(barBeatAtTick(pattern, currentTick));

	const visibleStartX = $derived(-offsetX - WINDOW_BUFFER_PX);
	const visibleEndX = $derived(viewportWidth - offsetX + WINDOW_BUFFER_PX);

	const visibleBars = $derived(
		bars.filter(
			(bar) => xForTick(bar.endTick) >= visibleStartX && xForTick(bar.startTick) <= visibleEndX
		)
	);
	const visibleSections = $derived(
		pattern.sections.filter((section) => {
			const x = xForTick(section.tick);
			return x >= visibleStartX && x <= visibleEndX;
		})
	);
	const activeSection = $derived.by(() => {
		let active = null as null | { tick: number; name: string };
		for (const section of pattern.sections) {
			if (section.tick > currentTick) break;
			active = section;
		}
		return active;
	});
	const visibleByLane = $derived.by(() => {
		const byLane = new Map<DrumLaneId, { hit: DrumHit; x: number }[]>();
		for (const lane of DRUM_LANES) byLane.set(lane.id, []);
		for (const hit of pattern.hits) {
			const x = xForTick(hit.tick);
			if (x < visibleStartX) continue;
			if (x > visibleEndX) break;
			byLane.get(hit.lane)?.push({ hit, x });
		}
		return byLane;
	});

	$effect(() => {
		const element = viewportEl;
		if (!element) return;

		const update = () => (viewportWidth = element.clientWidth || 800);
		update();

		const observer = new ResizeObserver(update);
		observer.observe(element);
		return () => observer.disconnect();
	});

	function xForTick(tick: number): number {
		return Math.round((tick / (pattern.ppq / 4)) * BEAT_WIDTH);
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

	function hitOpacity(hit: DrumHit): number {
		const base = 0.45 + (hit.velocity / 127) * 0.55;
		if ((hit.flags & DrumEventFlag.Ghost) !== 0) return Math.min(base, 0.35);
		if ((hit.flags & DrumEventFlag.Accent) !== 0) return 1;
		return Number(base.toFixed(2));
	}
</script>

<div class="drum-view">
	<div class="drum-body">
		<div class="lane-labels">
			<div class="lane-label ruler-spacer">Bar</div>
			{#each DRUM_LANES as lane (lane.id)}
				<div class="lane-label" style="height: {ROW_HEIGHT}px" title={lane.name}>{lane.code}</div>
			{/each}
		</div>

		<div class="drum-viewport" bind:this={viewportEl}>
			<div class="section-strip" style="height: {STRIP_HEIGHT}px">
				{#if activeSection}
					<span class="strip-active">{activeSection.name}</span>
				{/if}
				<span class="strip-position">
					Bar {currentPosition.bar}{currentPosition.beat > 1 ? `.${currentPosition.beat}` : ''}
				</span>
			</div>
			<div
				class="drum-track"
				style="width: {trackWidth}px; transform: translateX({offsetX}px)"
			>
				<div class="ruler" style="height: {RULER_HEIGHT}px">
					{#each visibleBars as bar (bar.index)}
						<div
							class="bar-label"
							style="left: {xForTick(bar.startTick)}px; width: {Math.max(BEAT_WIDTH, xForTick(bar.endTick) - xForTick(bar.startTick))}px"
						>
							{bar.index + 1}
						</div>
					{/each}
					{#each visibleSections as section (section.tick + ':' + section.name)}
						<button
							type="button"
							class="section-label {section.tick === activeSection?.tick ? 'active' : ''}"
							style="left: {xForTick(section.tick)}px"
							title={onSeek ? `Jump to ${section.name}` : section.name}
							onclick={() => onSeek?.(tickToSongMs(pattern, alignment, section.tick))}
						>
							{section.name}
						</button>
					{/each}
				</div>

				<div class="bar-lines" aria-hidden="true">
					{#each visibleBars as bar (bar.index)}
						<div class="bar-line" style="left: {xForTick(bar.startTick)}px"></div>
					{/each}
				</div>

				{#each DRUM_LANES as lane (lane.id)}
					<div class="lane-row" style="height: {ROW_HEIGHT}px">
						{#each visibleByLane.get(lane.id) ?? [] as item (item.hit.tick + ':' + item.hit.lane)}
							<span
								class="hit {(item.hit.flags & DrumEventFlag.Accent) !== 0 ? 'accent' : ''} {(item.hit.flags & DrumEventFlag.Ghost) !== 0 ? 'ghost' : ''}"
								style="left: {item.x}px; --hit-color: {laneColor(lane.id)}; opacity: {hitOpacity(item.hit)}"
							>
								<svg
									class="glyph"
									viewBox="0 0 24 24"
									width={GLYPH_SIZE}
									height={GLYPH_SIZE}
									aria-hidden="true"
								>
									{#if isCymbalLane(lane.id)}
										{#if (item.hit.flags & DrumEventFlag.Open) !== 0}
											<path d="M3 9.5 C3 3 21 3 21 9.5" />
											<path d="M3 14.5 C3 21 21 21 21 14.5" />
										{:else if (item.hit.flags & DrumEventFlag.HalfOpen) !== 0}
											<ellipse cx="12" cy="12" rx="9.5" ry="6" />
										{:else}
											<line x1="2" y1="2" x2="22" y2="22" />
											<line x1="22" y1="2" x2="2" y2="22" />
										{/if}
									{:else}
										<circle class="dot" cx="12" cy="12" r="10" />
									{/if}
								</svg>
							</span>
						{/each}
					</div>
				{/each}
			</div>

			<div class="playhead {playing ? '' : 'paused'}" aria-hidden="true" style="left: {ANCHOR_PX}px"></div>
		</div>
	</div>
</div>

<style>
	.drum-view {
		display: flex;
		flex-direction: column;
		width: 100%;
		min-width: 0;
		overflow: hidden;
	}

	.drum-body {
		display: flex;
		width: 100%;
		min-width: 0;
	}

	.lane-labels {
		flex: 0 0 auto;
		width: 44px;
		border-right: 1px solid var(--sg-border-subtle, #2a3242);
	}

	.lane-label {
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 11px;
		font-weight: 600;
		color: var(--sg-text-muted, #9aa4b5);
		border-bottom: 1px solid var(--sg-border-subtle, #2a3242);
		box-sizing: border-box;
	}

	/* Align with the track, which is offset below the pinned section strip. */
	.lane-labels {
		margin-top: 26px;
	}

	.ruler-spacer {
		height: 54px;
	}

	.drum-viewport {
		position: relative;
		flex: 1 1 auto;
		/* min-width: 0 lets the viewport shrink below the track's fixed pixel width;
		   without it the flex item's min-content (the whole track) blows out the page. */
		min-width: 0;
		overflow: hidden;
	}

	/* Pinned section header: the active section locks here while upcoming ones
	   scroll into view in the ruler below. */
	.section-strip {
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		z-index: 2;
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 0 8px;
		background: rgba(12, 10, 8, 0.88);
		border-bottom: 1px solid var(--sg-border-subtle, #2a3242);
		overflow: hidden;
		white-space: nowrap;
	}

	.strip-position {
		margin-left: auto;
		padding-right: 8px;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
		color: var(--sg-text-muted, #9aa4b5);
	}

	.strip-active {
		font-size: 13px;
		font-weight: 700;
		color: var(--sg-accent, #6ea8fe);
	}

	.drum-track {
		position: relative;
		will-change: transform;
		/* Guitar-neck backdrop for the play track: dark orange-brown with
		   horizontal grain streaks. */
		margin-top: 26px;
		background:
			repeating-linear-gradient(
				180deg,
				rgba(255, 200, 120, 0.05) 0 1px,
				transparent 1px 7px
			),
			linear-gradient(180deg, #33200f 0%, #402812 45%, #241407 100%);
	}

	.ruler {
		position: relative;
		background: rgba(0, 0, 0, 0.4);
		border-bottom: 1px solid var(--sg-border-subtle, #2a3242);
	}

	.bar-label {
		position: absolute;
		top: 2px;
		font-size: 11px;
		color: var(--sg-text-muted, #9aa4b5);
		text-align: left;
		padding-left: 4px;
		box-sizing: border-box;
		overflow: hidden;
	}

	.section-label {
		position: absolute;
		bottom: 2px;
		background: transparent;
		border: 0;
		color: var(--sg-text-muted, #9aa4b5);
		font-size: 12px;
		font-weight: 600;
		padding: 2px 6px;
		cursor: pointer;
		white-space: nowrap;
	}

	.section-label.active {
		color: var(--sg-accent, #6ea8fe);
	}

	.bar-lines {
		position: absolute;
		inset: 54px 0 0 0;
		pointer-events: none;
	}

	/* Fret wires: bar lines read as metal frets on the neck. */
	.bar-line {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 2px;
		background: rgba(226, 226, 236, 0.28);
		shape-rendering: crispEdges;
	}

	.lane-row {
		position: relative;
		border-bottom: 1px solid rgba(255, 200, 120, 0.12);
	}

	.hit {
		position: absolute;
		top: 50%;
		transform: translateY(-50%);
		color: var(--hit-color);
		display: flex;
	}

	.hit.accent .glyph {
		stroke-width: 3.5;
	}

	.glyph line,
	.glyph circle,
	.glyph ellipse,
	.glyph path {
		stroke: currentColor;
		stroke-width: 2.5;
		stroke-linecap: butt;
		fill: none;
		shape-rendering: geometricPrecision;
	}

	.glyph .dot {
		fill: currentColor;
		stroke: none;
	}

	.playhead {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 2px;
		background: var(--sg-accent, #6ea8fe);
		pointer-events: none;
		shape-rendering: crispEdges;
	}

	.playhead.paused {
		opacity: 0.4;
	}
</style>