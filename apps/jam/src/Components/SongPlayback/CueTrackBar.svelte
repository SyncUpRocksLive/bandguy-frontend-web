<script lang="ts">
	import type { CueMarker } from '@shared/parsers/tracks/MarkerCueTrack';

	interface Props {
		markers?: CueMarker[];
		durationMs: number;
		playbackTime: number;
		readOnly?: boolean;
		onSeek?: (timeMs: number) => void;
	}

	let { markers = [], durationMs, playbackTime, readOnly = false, onSeek }: Props = $props();

	const INTRO_COLOR = '#64748b';

	let dragging = $state(false);
	let trackEl = $state<HTMLDivElement | null>(null);

	/**
	 * Cue markers sorted by time. Songs whose first cue is not at 0 get an
	 * implicit "Intro" cue for the opening section.
	 */
	const cues = $derived.by(() => {
		const sorted = [...markers].sort((a, b) => a.timeMs - b.timeMs);
		if (sorted.length === 0 || sorted[0].timeMs <= 0) return sorted;

		return [{ id: '__intro', timeMs: 0, name: 'Intro', color: INTRO_COLOR }, ...sorted];
	});

	function ratio(ms: number): number {
		if (durationMs <= 0) return 0;
		return Math.min(1, Math.max(0, ms / durationMs));
	}

	function clampTime(ms: number): number {
		return Math.min(durationMs, Math.max(0, Math.round(ms)));
	}

	function formatTime(ms: number): string {
		const totalSeconds = Math.floor(clampTime(ms) / 1000);
		return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
	}

	function withAlpha(hex: string, alpha: number): string {
		const value = hex.replace('#', '');
		const r = parseInt(value.slice(0, 2), 16);
		const g = parseInt(value.slice(2, 4), 16);
		const b = parseInt(value.slice(4, 6), 16);
		return `rgba(${r}, ${g}, ${b}, ${alpha})`;
	}

	const sections = $derived(
		cues.map((cue, index) => {
			const startPct = ratio(cue.timeMs) * 100;
			const endMs = index + 1 < cues.length ? cues[index + 1].timeMs : durationMs;
			return { cue, startPct, endPct: ratio(endMs) * 100 };
		})
	);

	const activeIndex = $derived.by(() => {
		let found = -1;
		for (const [index, cue] of cues.entries()) {
			if (cue.timeMs <= playbackTime) found = index;
			else break;
		}
		return found;
	});

	const activeCue = $derived(activeIndex >= 0 ? cues[activeIndex] : null);
	const nextCue = $derived(cues.find((cue) => cue.timeMs > playbackTime) ?? null);
	const progressPct = $derived(ratio(playbackTime) * 100);
	const activeColor = $derived(activeCue?.color ?? '#60a5fa');

	function seek(ms: number) {
		if (readOnly) return;
		onSeek?.(clampTime(ms));
	}

	function timeFromClientX(clientX: number): number {
		const rect = trackEl?.getBoundingClientRect();
		if (!rect || rect.width === 0) return playbackTime;
		return clampTime(((clientX - rect.left) / rect.width) * durationMs);
	}

	function beginScrub(event: PointerEvent) {
		if (readOnly || event.button !== 0) return;
		dragging = true;
		seek(timeFromClientX(event.clientX));
		try {
			trackEl?.setPointerCapture(event.pointerId);
		} catch {
			// Synthetic pointers (tests) cannot be captured; scrubbing still works.
		}
	}

	function moveScrub(event: PointerEvent) {
		if (!dragging) return;
		seek(timeFromClientX(event.clientX));
	}

	function endScrub(event: PointerEvent) {
		if (!dragging) return;
		dragging = false;
		if (trackEl?.hasPointerCapture(event.pointerId)) {
			trackEl.releasePointerCapture(event.pointerId);
		}
	}

	function handleKeydown(event: KeyboardEvent) {
		if (readOnly) return;

		const steps: Record<string, number> = {
			ArrowLeft: -1_000,
			ArrowRight: 1_000,
			PageDown: -10_000,
			PageUp: 10_000
		};

		if (event.key === 'Home') {
			event.preventDefault();
			seek(0);
		} else if (event.key === 'End') {
			event.preventDefault();
			seek(durationMs);
		} else if (steps[event.key] !== undefined) {
			event.preventDefault();
			seek(playbackTime + steps[event.key]);
		}
	}
</script>

<div class="cue-bar" class:read-only={readOnly} class:dragging>
	<div class="bar-shell">
		<div
			class="track"
			bind:this={trackEl}
			role="slider"
			tabindex={readOnly ? -1 : 0}
			aria-label="Song position"
			aria-valuemin={0}
			aria-valuemax={durationMs}
			aria-valuenow={Math.round(playbackTime)}
			aria-valuetext={`${formatTime(playbackTime)} of ${formatTime(durationMs)}${activeCue ? `, ${activeCue.name}` : ''}`}
			onpointerdown={beginScrub}
			onpointermove={moveScrub}
			onpointerup={endScrub}
			onpointercancel={endScrub}
			onkeydown={handleKeydown}
		>
			<div class="segments" aria-hidden="true">
				{#each sections as section (section.cue.id)}
					<div
						class="segment"
						class:active={section.cue.id === activeCue?.id}
						style={`left: ${section.startPct}%; width: ${Math.max(0, section.endPct - section.startPct)}%; background: ${withAlpha(section.cue.color, section.cue.id === activeCue?.id ? 0.55 : 0.18)}`}
					>
						<span class="segment-label">{section.cue.name}</span>
					</div>
				{/each}
			</div>
			<div class="elapsed" style={`width: ${progressPct}%`} aria-hidden="true"></div>
		</div>

		{#each sections as section (section.cue.id)}
			{@const isActive = section.cue.id === activeCue?.id}
			{@const isPassed = section.cue.timeMs <= playbackTime}
			<button
				type="button"
				class="cue"
				class:active={isActive}
				class:passed={isPassed}
				style={`left: ${section.startPct}%; --cue-color: ${section.cue.color}`}
				disabled={readOnly}
				onpointerdown={(event) => event.stopPropagation()}
				onclick={(event) => {
					event.stopPropagation();
					seek(section.cue.timeMs);
				}}
				aria-label={`Go to ${section.cue.name} at ${formatTime(section.cue.timeMs)}${isActive ? ' (current section)' : ''}`}
				aria-current={isActive ? 'true' : undefined}
			>
				<span class="cue-line" aria-hidden="true"></span>
			</button>
		{/each}

		<div class="position-marker" style={`left: ${progressPct}%`} aria-hidden="true">
			<svg xmlns="http://www.w3.org/2000/svg" width="12" height="16" viewBox="0 0 12 16" fill="none">
				<path
					d="M3.25 3.25 9 8l-5.75 4.75"
					stroke="#f8fafc"
					stroke-width="2.5"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</svg>
		</div>
	</div>

	<div class="readout">
		{#if activeCue}
			<span class="swatch" style={`background: ${activeCue.color}`} aria-hidden="true"></span>
			<span class="current-name">{activeCue.name}</span>
		{:else}
			<span class="current-name muted">No cue</span>
		{/if}
		{#if nextCue}
			<span class="arrow-sep" aria-hidden="true">&gt;&gt;</span>
			<span class="next-name">{nextCue.name}</span>
		{:else if cues.length}
			<span class="arrow-sep" aria-hidden="true">&gt;&gt;</span>
			<span class="next-name muted">End</span>
		{/if}
	</div>
</div>

<style>
	.cue-bar {
		--track-height: 16px;
		--bar-pad-top: 2px;
		--bar-pad-bottom: 12px;
		--cue-hit-width: 30px;
		--cue-line-width: 4px;

		width: 100%;
		padding: 0;
		color: var(--sg-text);
		user-select: none;
		box-sizing: border-box;
	}

	.bar-shell {
		position: relative;
		padding: var(--bar-pad-top) 0 var(--bar-pad-bottom);
		touch-action: none;
	}

	.track {
		position: relative;
		height: var(--track-height);
		border-radius: calc(var(--track-height) / 2);
		background: var(--sg-surface-solid);
		box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.6);
		cursor: pointer;
		outline: none;
		overflow: hidden;
	}

	.track:focus-visible {
		box-shadow:
			inset 0 1px 2px rgba(0, 0, 0, 0.6),
			0 0 0 2px rgba(96, 165, 250, 0.8);
	}

	.read-only .track {
		cursor: default;
	}

	.segments {
		position: absolute;
		inset: 0;
	}

	.segment {
		position: absolute;
		top: 0;
		bottom: 0;
		display: flex;
		align-items: center;
		overflow: hidden;
	}

	.segment.active {
		box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.22);
	}

	.segment-label {
		padding: 0 7px;
		color: rgba(255, 255, 255, 0.92);
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.08em;
		line-height: 1;
		text-transform: uppercase;
		white-space: nowrap;
		text-shadow: 0 1px 2px rgba(0, 0, 0, 0.75);
		pointer-events: none;
	}

	.elapsed {
		position: absolute;
		inset: 0 auto 0 0;
		background: rgba(255, 255, 255, 0.1);
		border-right: 1px solid rgba(255, 255, 255, 0.35);
	}

	/* Cue needles: thick, hang below the bar, generous click target */
	.cue {
		position: absolute;
		top: 0;
		width: var(--cue-hit-width);
		height: calc(var(--bar-pad-top) + var(--track-height) + 8px);
		margin: 0;
		padding: 0;
		border: 0;
		background: transparent;
		transform: translateX(-50%);
		cursor: pointer;
	}

	.cue:disabled {
		cursor: default;
	}

	.cue:focus-visible {
		outline: none;
	}

	.cue-line {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 50%;
		width: var(--cue-line-width);
		border-radius: 2px;
		background: var(--cue-color);
		box-shadow: 0 0 6px rgba(0, 0, 0, 0.55);
		transform: translateX(-50%);
		transition:
			width 0.12s ease,
			box-shadow 0.12s ease;
	}

	.cue.passed .cue-line {
		opacity: 0.85;
	}

	.cue.active .cue-line {
		width: 6px;
		box-shadow:
			0 0 0 1px rgba(255, 255, 255, 0.7),
			0 0 8px var(--cue-color);
	}

	.cue:hover .cue-line,
	.cue:focus-visible .cue-line {
		width: 7px;
		box-shadow:
			0 0 0 1px rgba(255, 255, 255, 0.8),
			0 0 10px var(--cue-color);
	}

	.position-marker {
		position: absolute;
		top: calc(var(--bar-pad-top) + var(--track-height) / 2);
		display: flex;
		align-items: center;
		transform: translate(-50%, -50%);
		filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 0.85));
		pointer-events: none;
	}

	.dragging .position-marker {
		filter: drop-shadow(0 0 6px rgba(248, 250, 252, 0.65));
	}

	.readout {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		font-size: 12px;
		letter-spacing: 0.06em;
		color: var(--sg-text-muted);
	}

	.current-name {
		color: var(--sg-text-strong);
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.current-name.muted {
		color: var(--sg-text-muted);
		font-weight: 500;
	}

	.swatch {
		width: 9px;
		height: 9px;
		border-radius: 3px;
	}

	.arrow-sep {
		color: var(--sg-text-muted);
		font-weight: 700;
		letter-spacing: 0.04em;
	}

	.next-name {
		color: var(--sg-text);
		font-weight: 700;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}

	.next-name.muted {
		color: var(--sg-text-muted);
		font-weight: 500;
	}

	@media (max-width: 520px) {
		.readout {
			font-size: 11px;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.cue-line {
			transition: none;
		}
	}
</style>
