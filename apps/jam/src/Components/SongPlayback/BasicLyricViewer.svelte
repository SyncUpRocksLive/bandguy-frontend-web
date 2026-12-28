<script lang="ts">
	import type { Lyric } from '@shared/parsers/lyrics/Lyrics';
	import { buildDisplayLines, buildGroups, groupAlpha, visibleGroupsAt, type ChordMark, type DisplayCell, type DisplayLine, type DisplayGroup } from '@shared/display/lyricDisplay';

	const LinesPerGroup = 2;
	const VisibleGroups = 2;
	const LeadIndicatorThreshold = 2000;

	interface Props {
		lyrics: Lyric;
		tick: number;
	}

	let { lyrics, tick }: Props = $props();

	/*
	 * Everything here is absolute song time: cues, line times, word times and chord times all
	 * come from the same clock, so nothing is shifted before comparing them.
	 *
	 * `[offset:]` and `[length:]` are recorded in `lyrics.meta` but deliberately not applied.
	 * If they are ever supported, the right place is a single adjustment pass that rebuilds the
	 * lyric values (all times shifted, or the file regenerated), not a transform hidden inside
	 * the viewer - which would also put the lyrics out of step with the cues.
	 */

	const displayLines = $derived(buildDisplayLines(lyrics));

	const groupData = $derived(buildGroups(displayLines, lyrics.duration, LinesPerGroup, VisibleGroups));

	/**
	 * A group holds its slot while it is on screen: the group that starts playing
	 * stays where it is and the next group cues into the free slot, so lines never
	 * jump from the bottom of the display to the top.
	 */
	const visibleGroups = $derived(visibleGroupsAt(groupData, tick, VisibleGroups));

	/**
	 * Queued groups fade in over the time they wait, so a group that is only a
	 * heartbeat away appears quickly and one that waits several seconds eases in
	 * instead of snapping on.
	 */
	function opacityOf(group: DisplayGroup) {
		return groupAlpha(groupData, group.key, tick);
	}

	function isLineActive(line: DisplayLine) {
		return tick >= line.time && tick < line.time + line.duration;
	}

	/** A segment is highlighted for exactly its own time slot. */
	function isCellActive(cell: DisplayCell) {
		return tick >= cell.time && tick < cell.time + cell.duration;
	}

	function isChordActive(mark: ChordMark) {
		return tick >= mark.time && tick < mark.end;
	}

	function shouldShowLeadIndicator(line: DisplayLine) {
		// TODO: For basic lyric, show indicator in first line... and, after any blank line
		return line.time > tick;
	}

	function leadIndicatorWidth(line: DisplayLine) {
		const remaining = line.time - tick;
		if (remaining <= 0) {
			return 0;
		}

		if (remaining >= LeadIndicatorThreshold) {
			return 90;
		}

		return (remaining / LeadIndicatorThreshold) * 90;
	}
</script>

<div class="lyric-viewer">
	<div class="lyric-groups">
		{#each visibleGroups as group (group.key)}
			<div class="lyric-group" style:opacity={opacityOf(group)}>
				{#each group.lines as line, lineIndex (lineIndex)}
					<div class="lyric-line-wrapper" class:active={isLineActive(line)}>
						{#if shouldShowLeadIndicator(line)}
							<div class="line-lead-container">
								<div class="line-lead" style="width: {leadIndicatorWidth(line)}%;"></div>
							</div>
						{/if}
						<div class="lyric-line">
							<div class="lyric-text">
								{#if line.hasText && line.cells.length > 0}
									{#each line.cells as cell, index (index)}
										<span class="word-group">
											{#if line.showChords}
												<span class="chord-row">
													{#if cell.chords.length > 0}
														{#each cell.chords as mark, chordIndex (chordIndex)}
															<span class="chord-text" class:active={isChordActive(mark)}>{mark.chord}</span>
														{/each}
													{:else}
														<span class="chord-text">&nbsp;</span>
													{/if}
												</span>
											{/if}
											<span class="word-text" class:active={isCellActive(cell)}>{cell.text}</span>
										</span>
									{/each}
								{:else if line.hasText}
									<span class="word-text plain" class:active={isLineActive(line)}>{line.text}</span>
								{:else}
									<!-- Instrumental line: chord changes, nothing to sing -->
									<span class="word-group">
										<span class="chord-row">
											{#each line.chords as mark, chordIndex (chordIndex)}
												<span class="chord-text" class:active={isChordActive(mark)}>{mark.chord}</span>
											{/each}
										</span>
									</span>
								{/if}
							</div>
						</div>
					</div>
				{/each}
			</div>
		{/each}
	</div>
</div>

<style>
	.lyric-viewer {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 100%;
		background: rgba(0, 0, 0, 0);
		color: var(--sg-text-strong);
		text-align: center;
		padding: 2rem;
	}

	.lyric-groups {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
		max-width: 100%;
	}

	.lyric-group {
		transition: opacity 120ms linear;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		animation: fadeIn 0.3s ease-in;
	}

	.lyric-line-wrapper {
		position: relative;
		overflow: hidden;
		padding: 0.55rem 1rem;
		border-radius: 0.95rem;
		background: rgba(255, 255, 255, 0.04);
	}

	.line-lead-container {
		display: flex;
		justify-content: center;
		margin-bottom: 0.35rem;
		color: rgba(64, 156, 255, 0.329);
	}

	.line-lead {
		height: 2px;
		background: rgba(64, 156, 255, 0.85);
		border-radius: 1px;
		transition: width 0.1s linear;
		max-width: 90%;
	}

	.lyric-line {
		display: flex;
		justify-content: center;
		align-items: center;
	}

	.lyric-text {
		position: relative;
		display: inline-flex;
		flex-wrap: wrap;
		justify-content: center;
		padding: 0.25rem 0.5rem;
		/* Segments sit close so the text reads the way it is sung, but not so close
		   that the chord label of one syllable runs into the next one. */
		gap: 0.4rem;
	}

	.word-group,
	.word-text,
	.chord-text {
		position: relative;
		z-index: 1;
	}

	.lyric-line {
		position: relative;
	}

	.word-group {
		position: relative;
		display: inline-flex;
		/* Sized by its content, never squeezed by the flex line: a squeezed group
		   would make the chord row overlap the next one. */
		flex: 0 0 auto;
		flex-direction: column;
		/* flex-start: chord and syllable have to share the same left edge. */
		align-items: flex-start;
		white-space: pre;
	}

	/*
	 * A chord starts directly above the segment it belongs to: the change and the
	 * syllable share the same time, so they share the same left edge. The row is a
	 * normal in-flow box sized to its own content - a name that is wider than the
	 * syllable pushes the following words right instead of running into the next
	 * chord, and several chords on one segment keep the gap between them. The text
	 * inside the group is left aligned too, so syllable and chord always start at
	 * the same x.
	 */
	.chord-row {
		display: flex;
		flex-wrap: nowrap;
		justify-content: flex-start;
		/* Wide enough that two labels on one syllable never read as one word. */
		gap: 0.75rem;
		white-space: pre;
		font-size: 0.9rem;
		line-height: 1.1;
	}

	.chord-text {
		/* Never shrink a label: shrinking moves its box origin, so the text of two
		   labels would be drawn on top of each other instead of next to each other. */
		flex: 0 0 auto;
	}

	.word-text,
	.chord-text {
		white-space: pre;
	}

	.chord-text {
		color: var(--sg-text-muted);
	}

	.chord-text.active {
		color: var(--sg-danger);
	}

	.word-text {
		color: var(--sg-text);
	}

	/* The highlight is on or off - a segment is red for exactly its time slot. */
	.word-text.active {
		color: var(--sg-danger);
	}

	/* Plain (Basic) lines have no segments, so they wrap normally. */
	.word-text.plain {
		white-space: normal;
	}

	.lyric-line-wrapper.active {
		background: rgba(255, 255, 255, 0.08);
	}

	@keyframes fadeIn {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}

	@media (max-width: 768px) {
		.lyric-viewer {
			padding: 1rem;
		}

		.lyric-line {
			font-size: 1.2rem;
		}
	}
</style>
