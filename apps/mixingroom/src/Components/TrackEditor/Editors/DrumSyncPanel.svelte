<!--
@component
Drum-tab alignment panel. Anchors are absolute `{tick, ms}` pairs, so the ladder order (start, end,
middle, refine) is guided here but nothing depends on it.

Cues are advisory: a cue that sits off its bar line is listed with a one-click anchor. The cue
marker itself is never moved.
-->
<script lang="ts">
	import { formatPosition } from '@shared/display/CueTime';
	import {
		DRUM_CUE_TOLERANCE_MS,
		alignmentCoverage,
		alignmentSegments,
		analyseCues,
		barBeatAtTick,
		barNumberAtTick,
		nudgeAnchor,
		removeAnchor,
		suggestNextAnchorTick,
		tickToSongMs,
		upsertAnchor,
		type DrumAlignment,
		type DrumAlignmentSegment,
		type DrumCueLike,
		type DrumCueOffset
	} from '@shared/parsers/tracks/DrumAlignment';
	import type { DrumBar, DrumPattern } from '@shared/parsers/tracks/DrumTabPattern';

	interface Props {
		pattern: DrumPattern;
		bars: DrumBar[];
		alignment: DrumAlignment;
		cues: readonly DrumCueLike[];
		positionMs: number;
		/** Position picked in the grid or in this panel; null means "use the suggestion". */
		selectedTick: number | null;
		onselecttick: (tick: number | null) => void;
		onchange: (next: DrumAlignment) => void;
		onseek: (timeMs: number) => void;
	}

	let {
		pattern,
		bars,
		alignment,
		cues,
		positionMs,
		selectedTick,
		onselecttick,
		onchange,
		onseek
	}: Props = $props();

	const segments = $derived(alignmentSegments(pattern, alignment));
	const coverage = $derived(alignmentCoverage(pattern, alignment));
	const cueOffsets = $derived(analyseCues(pattern, alignment, cues));
	const offGridCues = $derived(cueOffsets.filter((cue) => cue.offGrid));
	const lastBar = $derived(Math.max(1, bars.length));

	let helpOpen = $state(false);

	function barTick(barNumber: number): number {
		return bars[Math.min(Math.max(barNumber, 1), bars.length) - 1]?.startTick ?? 0;
	}

	function tickMs(tick: number): number {
		return tickToSongMs(pattern, alignment, tick);
	}

	/** Start, end, middle, refine: the order the anchors are worth placing in. */
	const nextStep = $derived.by(() => {
		if (alignment.anchors.length === 0) {
			return { bar: 1, label: 'Set the first bar where the recording starts' };
		}
		if (alignment.anchors.length === 1) {
			return { bar: lastBar, label: 'Set the last bar so the tempo scale is right' };
		}

		const suggestion = suggestNextAnchorTick(pattern, alignment);
		return {
			bar: suggestion === null ? lastBar : barNumberAtTick(pattern, suggestion),
			label: 'Check the middle of the widest gap'
		};
	});

	const activeTick = $derived(selectedTick ?? barTick(nextStep.bar));
	const activeBar = $derived(barNumberAtTick(pattern, activeTick));
	const activePosition = $derived(barBeatAtTick(pattern, activeTick));

	function addAnchorAt(tick: number, ms: number) {
		onchange(upsertAnchor(alignment, tick, Math.round(ms)));
		onselecttick(null);
	}

	function barPosition(tick: number): string {
		const position = barBeatAtTick(pattern, tick);
		return position.beat > 1 ? `${position.bar}.${position.beat}` : String(position.bar);
	}

	function alignDrumsToCue(cue: DrumCueOffset) {
		addAnchorAt(barTick(cue.bar), cue.timeMs);
	}

	function warningLabel(warning: DrumAlignmentSegment['warning']): string {
		switch (warning) {
			case 'double': return 'counted twice?';
			case 'half': return 'counted half?';
			default: return 'tempo mismatch';
		}
	}
</script>

<div class="sync-panel">
	<div class="sync-bar">
		<div class="sync-status">
			<strong>Sync</strong>
			{#if alignment.anchors.length === 0}
				<span class="pill">Unwarped · pattern tempo map</span>
			{:else}
				<span class="pill warped">
					{alignment.anchors.length} anchor{alignment.anchors.length === 1 ? '' : 's'}
				</span>
			{/if}
			{#if coverage.gaps.length > 0}
				<span class="coverage" title="Bars between anchors, where drift has nothing to correct it">
					widest gap: bars {coverage.gaps[0].fromBar}–{coverage.gaps[0].toBar} ({coverage.gaps[0].bars})
				</span>
			{/if}
		</div>

		<div class="sync-step">
			<button
				type="button"
				class="btn-small"
				title="Play from here"
				onclick={() => onseek(tickMs(activeTick))}
			>
				▶
			</button>
			<label class="bar-field">
				Bar
				<input
					type="number"
					min="1"
					max={lastBar}
					value={activeBar}
					oninput={(event) => onselecttick(barTick(Number(event.currentTarget.value) || 1))}
				/>
			</label>
			<span class="bar-readout" title="Selected position">
				{activePosition.beat > 1 ? `beat ${activePosition.beat}` : 'downbeat'}
			</span>
			<button type="button" class="btn-small primary" onclick={() => addAnchorAt(activeTick, positionMs)}>
				Set at {formatPosition(positionMs)}
			</button>
			<span class="help-wrap">
				<button
					type="button"
					class="help"
					aria-label="How to sync"
					aria-expanded={helpOpen}
					onclick={() => (helpOpen = !helpOpen)}
				>
					?
				</button>
				<span class="help-bubble {helpOpen ? 'open' : ''}" role="tooltip">{nextStep.label}</span>
			</span>
		</div>

		{#if alignment.anchors.length > 0}
			<button
				type="button"
				class="btn-small"
				title="Remove every anchor and use the pattern tempo map again"
				onclick={() => onchange({ version: 1, anchors: [] })}
			>
				Reset
			</button>
		{/if}
	</div>

	{#if alignment.anchors.length > 0}
		<div class="sync-columns">
			<div class="sync-block">
				<h4>Anchors</h4>
				<table>
					<thead>
						<tr><th>Bar</th><th>Time</th><th>Nudge</th><th></th></tr>
					</thead>
					<tbody>
						{#each alignment.anchors as anchor (anchor.tick)}
							<tr>
								<td>
									<button type="button" class="link" onclick={() => onseek(tickMs(anchor.tick))}>
										{barPosition(anchor.tick)}
									</button>
								</td>
								<td class="mono">{formatPosition(anchor.ms)}</td>
								<td class="nudge">
									<button type="button" class="btn-small" onclick={() => onchange(nudgeAnchor(alignment, anchor.tick, -100))}>−100</button>
									<button type="button" class="btn-small" onclick={() => onchange(nudgeAnchor(alignment, anchor.tick, -10))}>−10</button>
									<button type="button" class="btn-small" onclick={() => onchange(nudgeAnchor(alignment, anchor.tick, 10))}>+10</button>
									<button type="button" class="btn-small" onclick={() => onchange(nudgeAnchor(alignment, anchor.tick, 100))}>+100</button>
								</td>
								<td>
									<button
										type="button"
										class="btn-small"
										title="Remove this anchor"
										onclick={() => onchange(removeAnchor(alignment, anchor.tick))}
									>
										×
									</button>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>

			<div class="sync-block">
				<h4>Tempo per anchored span</h4>
				{#if segments.length === 0}
					<p class="hint">One anchor sets the offset. A second anchor sets the scale.</p>
				{:else}
					<table>
						<thead>
							<tr><th>Bars</th><th>Implied</th><th>Notated</th><th></th></tr>
						</thead>
						<tbody>
							{#each segments as segment (segment.fromTick)}
								<tr class={segment.warning ? 'warn' : ''}>
									<td class="mono">
										{barNumberAtTick(pattern, segment.fromTick)}–{barNumberAtTick(pattern, segment.toTick)}
									</td>
									<td class="mono">{segment.bpm.toFixed(1)} BPM</td>
									<td class="mono muted">{segment.notatedBpm.toFixed(1)}</td>
									<td class="warn-label">{segment.warning ? warningLabel(segment.warning) : ''}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				{/if}
			</div>

			<div class="sync-block">
				<h4>
					Cues
					{#if cues.length === 0}
						<span class="muted">none</span>
					{:else if offGridCues.length === 0}
						<span class="ok">all within {DRUM_CUE_TOLERANCE_MS} ms</span>
					{:else}
						<span class="warn-label">{offGridCues.length} off the grid</span>
					{/if}
				</h4>
				{#if cues.length > 0}
					<ul class="cue-list">
						{#each cueOffsets as cue (cue.id)}
							<li class={cue.offGrid ? 'off' : ''}>
								<button type="button" class="link" onclick={() => onseek(cue.timeMs)}>{cue.name}</button>
								<span class="mono muted">{formatPosition(cue.timeMs)}</span>
								<span class="mono">bar {cue.bar}.{cue.beat}</span>
								<span class="delta">
									{cue.offsetMs >= 0 ? '+' : '−'}{Math.abs(Math.round(cue.offsetMs))} ms
								</span>
								{#if cue.offGrid}
									<button
										type="button"
										class="btn-small"
										title="Move the drum grid so this bar lands on the cue"
										onclick={() => alignDrumsToCue(cue)}
									>
										Warp here
									</button>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		</div>
	{/if}
</div>

<style>
	.sync-panel {
		border: 1px solid var(--ed-border);
		border-radius: 6px;
		background-color: var(--ed-bg-alt);
		padding: 8px 10px;
		font-size: 12px;
		color: var(--ed-text);
	}

	.sync-bar {
		display: flex;
		align-items: center;
		gap: 14px;
		flex-wrap: wrap;
	}

	.sync-status,
	.sync-step {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.sync-status strong {
		color: var(--ed-accent);
	}

	.pill {
		border-radius: 999px;
		padding: 1px 8px;
		font-size: 11px;
		border: 1px solid var(--ed-border);
		color: var(--ed-text-muted);
	}

	.pill.warped {
		color: var(--ed-accent);
		border-color: var(--ed-accent);
	}

	.coverage,
	.bar-readout,
	.hint,
	.muted {
		color: var(--ed-text-faint);
	}

	.bar-field {
		display: flex;
		align-items: center;
		gap: 5px;
		color: var(--ed-text-muted);
	}

	.bar-field input {
		width: 14ch;
		text-align: center;
		background-color: var(--ed-bg);
		color: var(--ed-text);
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		padding: 2px 4px;
		font: inherit;
	}

	.btn-small {
		background-color: var(--ed-bg);
		color: var(--ed-text);
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		padding: 2px 7px;
		font: inherit;
		cursor: pointer;
	}

	.btn-small:hover {
		border-color: var(--ed-accent);
	}

	.btn-small.primary {
		border-color: var(--ed-accent);
		color: var(--ed-accent);
	}

	.help-wrap {
		position: relative;
		display: inline-flex;
	}

	.help {
		width: 18px;
		height: 18px;
		padding: 0;
		border: 1px solid var(--ed-border);
		border-radius: 50%;
		background: none;
		color: var(--ed-text-muted);
		font: inherit;
		font-size: 11px;
		line-height: 1;
		cursor: help;
	}

	.help-bubble {
		display: none;
		position: absolute;
		top: calc(100% + 6px);
		right: 0;
		z-index: 20;
		width: max-content;
		max-width: 32ch;
		padding: 6px 8px;
		border: 1px solid var(--ed-border);
		border-radius: 6px;
		background: var(--ed-bg);
		color: var(--ed-text);
		box-shadow: 0 6px 16px rgba(0, 0, 0, 0.25);
	}

	.help-wrap:hover .help-bubble,
	.help-wrap:focus-within .help-bubble,
	.help-bubble.open {
		display: block;
	}

	.sync-columns {
		display: flex;
		gap: 18px;
		flex-wrap: wrap;
		margin-top: 8px;
	}

	.sync-block {
		flex: 1 1 260px;
		min-width: 0;
	}

	h4 {
		margin: 0 0 4px;
		font-size: 11px;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--ed-text-muted);
	}

	table {
		width: 100%;
		border-collapse: collapse;
	}

	th {
		text-align: left;
		font-weight: 500;
		color: var(--ed-text-faint);
		font-size: 11px;
		padding-bottom: 2px;
	}

	td {
		padding: 1px 4px 1px 0;
	}

	.mono {
		font-variant-numeric: tabular-nums;
	}

	.nudge {
		white-space: nowrap;
	}

	.link {
		background: none;
		border: none;
		color: var(--ed-accent);
		font: inherit;
		cursor: pointer;
		padding: 0;
	}

	.warn-label {
		color: var(--ed-warning);
	}

	.ok {
		color: var(--ed-success);
	}

	.cue-list {
		list-style: none;
		margin: 0;
		padding: 0;
		max-height: 150px;
		overflow-y: auto;
	}

	.cue-list li {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 1px 0;
	}

	.cue-list li.off {
		color: var(--ed-warning);
	}

	.delta {
		font-variant-numeric: tabular-nums;
		min-width: 6ch;
	}
</style>
