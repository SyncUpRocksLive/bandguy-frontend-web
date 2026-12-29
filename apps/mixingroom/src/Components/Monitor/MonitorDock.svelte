<script lang="ts">
	import { untrack } from 'svelte';
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import { isAudioTrack } from '@shared/parsers/tracks/AudioTrack';
	import {
		isGlobalCueTrack,
		isMarkerCueTrack,
		parseMarkerCueConfiguration,
		type CueMarker,
		type MarkerCueTrack
	} from '@shared/parsers/tracks/MarkerCueTrack';
	import { isStaticTextTrack } from '@shared/parsers/tracks/TextTrack';
	import { formatPosition } from '@shared/display/CueTime';
	import { isMonitorableTrack, monitorSelection } from '@/Stores/MonitorSelection.svelte';
	import { songPlayback } from '@/Stores/SongPlayback.svelte';
	import { trackContentCache } from '@/Stores/TrackContentCache.svelte';
	import AudioMonitorCard from './AudioMonitorCard.svelte';
	import CueMonitorCard from './CueMonitorCard.svelte';
	import LyricMonitorCard from './LyricMonitorCard.svelte';
	import StaticTextMonitorCard from './StaticTextMonitorCard.svelte';

	interface Props {
		tracks: Track[];
		songDurationMilliseconds: number;
	}

	let { tracks, songDurationMilliseconds }: Props = $props();

	let collapsed = $state(false);

	// The song-wide cue track already has the timeline at the top; only other cue tracks belong in the dock.
	const pinnedTracks = $derived(
		monitorSelection.pinnedIds
			.map((id) => tracks.find((track) => track.id === id))
			.filter((track): track is Track => track !== undefined && isMonitorableTrack(track))
	);

	function cueMarkersFor(track: Track): CueMarker[] {
		const markers = (track as MarkerCueTrack).markers;
		if (Array.isArray(markers)) return markers;

		const parsed = parseMarkerCueConfiguration(track.configuration);
		return parsed.ok ? parsed.value.markers : [];
	}

	const globalCueMarkers = $derived.by(() => {
		const cueTrack = tracks.find(isGlobalCueTrack);
		return cueTrack ? cueMarkersFor(cueTrack) : [];
	});

	const lyricKey = $derived(
		pinnedTracks
			.filter((track) => track.format?.toUpperCase() === 'LYRIC')
			.map((track) => `${track.id}:${track.fileSetId}:${track.versionNumber}`)
			.join('|')
	);

	const textKey = $derived(
		pinnedTracks
			.filter(isStaticTextTrack)
			.map((track) => `${track.id}:${track.fileSetId}:${track.versionNumber}`)
			.join('|')
	);

	$effect(() => {
		songPlayback.setDuration(songDurationMilliseconds);
	});

	$effect(() => {
		lyricKey;
		textKey;
		untrack(() => {
			for (const track of pinnedTracks) {
				if (track.format?.toUpperCase() === 'LYRIC' && track.fileSetId) {
					void trackContentCache.getLyrics(track);
				} else if (isStaticTextTrack(track) && track.fileSetId) {
					void trackContentCache.getText(track);
				}
			}
		});
	});

	function seekTo(timeMs: number) {
		songPlayback.seek(timeMs);
	}
</script>

<section class="monitor-dock" class:collapsed aria-label="Song monitor">
	<header class="dock-header">
		<div class="transport">
			<button
				type="button"
				class="play"
				disabled={songDurationMilliseconds <= 0}
				aria-label={songPlayback.isPlaying ? 'Pause playback' : 'Play'}
				aria-pressed={songPlayback.isPlaying}
				onclick={() => songPlayback.toggle()}
			>
				{songPlayback.isPlaying ? 'Ⅱ' : '▶'}
			</button>
			<output class="time" aria-live="off">
				{formatPosition(songPlayback.positionMs)} / {formatPosition(songDurationMilliseconds)}
			</output>
		</div>

		<div class="chips">
			{#each pinnedTracks as track (track.id)}
				<span class="chip" class:active={!monitorSelection.isCollapsed(track.id)}>
					<button
						type="button"
						class="chip-label"
						title={monitorSelection.isCollapsed(track.id) ? 'Expand in monitor' : 'Collapse in monitor'}
						onclick={() => monitorSelection.toggleCollapsed(track.id)}
					>
						{track.name}
					</button>
					<button
						type="button"
						class="chip-close"
						title="Mute in monitor"
						aria-label={`Mute ${track.name} in monitor`}
						onclick={() => monitorSelection.unpin(track.id)}
					>
						×
					</button>
				</span>
			{/each}
			{#if pinnedTracks.length === 0}
				<span class="hint">All tracks are muted. Click 🎧 on a track to hear it in the monitor.</span>
			{/if}
		</div>

		<button
			type="button"
			class="collapse"
			title={collapsed ? 'Expand monitor' : 'Collapse monitor'}
			aria-label={collapsed ? 'Expand monitor' : 'Collapse monitor'}
			aria-expanded={!collapsed}
			onclick={() => (collapsed = !collapsed)}
		>
			{collapsed ? '▴' : '▾'}
		</button>
	</header>

	<div class="dock-body" class:hidden={collapsed}>
		<div class="scrub-row">
			<input
				class="scrub"
				type="range"
				min="0"
				max={Math.max(songDurationMilliseconds, 1)}
				step="1"
				value={songPlayback.positionMs}
				aria-label="Song position"
				disabled={songDurationMilliseconds <= 0}
				oninput={(event) => songPlayback.seek(event.currentTarget.valueAsNumber)}
			/>
		</div>

		{#if pinnedTracks.length > 0}
			<div class="cards">
				{#each pinnedTracks as track (track.id)}
					{@const isCollapsed = monitorSelection.isCollapsed(track.id)}
					<div class="card-shell" class:card-collapsed={isCollapsed}>
						<div class="card-label" title={track.name} aria-hidden="true">
							<span>{track.name}</span>
						</div>
						{#if isAudioTrack(track)}
							<!-- Audio stays mounted while collapsed so the clock and sound keep running. -->
							<div class="card-body" class:hidden={isCollapsed}>
								<AudioMonitorCard {track} />
							</div>
						{:else if !isCollapsed}
							<div class="card-body">
								{#if isMarkerCueTrack(track)}
									<CueMonitorCard
										markers={cueMarkersFor(track)}
										positionMs={songPlayback.positionMs}
										durationMs={songDurationMilliseconds}
										onSeek={seekTo}
									/>
								{:else if track.format?.toUpperCase() === 'LYRIC'}
									<LyricMonitorCard
										{track}
										positionMs={songPlayback.positionMs}
										onSeek={seekTo}
									/>
								{:else if isStaticTextTrack(track)}
									<StaticTextMonitorCard
										{track}
										cueMarkers={globalCueMarkers}
										positionMs={songPlayback.positionMs}
									/>
								{/if}
							</div>
						{/if}
					</div>
				{/each}
			</div>
		{/if}
	</div>
</section>

<style>
	.monitor-dock {
		display: flex;
		flex: 0 0 auto;
		flex-direction: column;
		max-height: 42vh;
		border-top: 1px solid var(--ed-border);
		background: var(--ed-bg-alt);
	}

	.dock-header {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 40px;
		padding: 4px 12px;
		border-bottom: 1px solid var(--ed-border-subtle);
	}

	.transport {
		display: flex;
		align-items: center;
		gap: 8px;
		flex: 0 0 auto;
	}

	.play {
		width: 30px;
		height: 30px;
		padding: 0;
		border: 1px solid var(--ed-accent);
		border-radius: 50%;
		background: var(--ed-accent);
		color: var(--ed-on-color);
		cursor: pointer;
		font-size: 13px;
		line-height: 1;
	}

	.play:disabled {
		opacity: 0.45;
		cursor: not-allowed;
	}

	.time {
		color: var(--ed-text);
		font-size: 12px;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	.chips {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 4px;
		min-width: 0;
		overflow-x: auto;
	}

	.chip {
		display: inline-flex;
		align-items: center;
		flex: 0 0 auto;
		border: 1px solid var(--ed-border);
		border-radius: 999px;
		background: var(--ed-bg-sunken);
		opacity: 0.65;
	}

	.chip.active {
		opacity: 1;
	}

	.chip-label,
	.chip-close {
		border: 0;
		background: none;
		color: var(--ed-text);
		cursor: pointer;
		font: inherit;
		font-size: 11px;
	}

	.chip-label {
		max-width: 12rem;
		overflow: hidden;
		padding: 3px 2px 3px 8px;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.chip-close {
		padding: 3px 7px 3px 4px;
		color: var(--ed-text-muted);
		font-size: 13px;
		line-height: 1;
	}

	.chip-close:hover {
		color: var(--ed-danger);
	}

	.hint {
		color: var(--ed-text-faint);
		font-size: 11px;
		white-space: nowrap;
	}

	.collapse {
		flex: 0 0 auto;
		width: 28px;
		height: 28px;
		padding: 0;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		background: var(--ed-bg);
		color: var(--ed-text-muted);
		cursor: pointer;
		font: inherit;
	}

	.scrub-row {
		padding: 0 12px;
	}

	.scrub {
		width: 100%;
		height: 18px;
		margin: 0;
		accent-color: var(--ed-accent);
	}

	.cards {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(240px, 1fr);
		gap: 8px;
		padding: 0 12px 10px;
		min-height: 0;
		overflow-x: auto;
		overflow-y: auto;
	}

	.card-shell {
		position: relative;
		display: flex;
		align-items: stretch;
		min-width: 0;
		border: 1px solid var(--ed-border-subtle);
		border-radius: 6px;
		background: var(--ed-bg);
		overflow: hidden;
	}

	.card-label {
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 22px;
		padding: 4px 0;
		border-right: 1px solid var(--ed-border-subtle);
		background: var(--ed-bg-sunken);
		overflow: hidden;
	}

	.card-label span {
		max-height: 100%;
		overflow: hidden;
		color: var(--ed-text-muted);
		font-size: 10px;
		font-weight: 600;
		letter-spacing: 0.03em;
		line-height: 1;
		text-overflow: ellipsis;
		white-space: nowrap;
		writing-mode: vertical-rl;
		transform: rotate(180deg);
	}

	.card-body {
		flex: 1;
		min-width: 0;
		padding: 5px 8px 5px 30px;
	}

	.card-collapsed {
		display: none;
	}

	.card-body.hidden {
		display: none;
	}

	.dock-body.hidden {
		display: none;
	}

	@media (max-width: 900px) {
		.cards {
			grid-auto-flow: row;
			grid-auto-columns: auto;
			max-height: 30vh;
			overflow-y: auto;
		}

		.hint {
			white-space: normal;
		}
	}
</style>
