<script lang="ts">
	import type { ChordEvent, Line, Lyric, Word } from '@shared/parsers/lyrics/Lyrics';
	import { LyricFormatVersion } from '@shared/parsers/lyrics/Lyrics';
	import BasicLyricViewer from '../Components/SongPlayback/BasicLyricViewer.svelte';

	interface Props {
		tick: number;
	}

	let { tick }: Props = $props();

	const duration = 24000;

	/**
	 * A line described the way the editor produces it: segments with their own
	 * start time, plus chord changes that may or may not sit on a segment.
	 */
	interface Segment {
		text: string;
		/** Offset from the line start. */
		at: number;
		chord?: string;
	}

	interface ChordChange {
		chord: string;
		at: number;
	}

	function makeLine(startTime: number, lineDuration: number, segments: Segment[], changes: ChordChange[] = []): Line {
		const words: Word[] = segments.map((segment, index) => {
			const next = segments[index + 1];
			const end = next ? startTime + next.at : startTime + lineDuration;
			return { time: startTime + segment.at, duration: end - (startTime + segment.at), text: segment.text };
		});
		const chords: ChordEvent[] = [
			...segments.filter((segment) => segment.chord).map((segment) => ({ time: startTime + segment.at, chord: segment.chord! })),
			...changes.map((change) => ({ time: startTime + change.at, chord: change.chord }))
		].sort((a, b) => a.time - b.time);

		return {
			time: startTime,
			duration: lineDuration,
			text: words.map((word) => word.text).join(''),
			words,
			...(chords.length > 0 ? { chords } : {})
		};
	}

	const plainSegments: Segment[][] = [
		[
			{ at: 0, text: 'We are testing ' },
			{ at: 1000, text: 'the lyric ' },
			{ at: 2000, text: 'viewer' }
		],
		[
			{ at: 0, text: 'Every segment ' },
			{ at: 1000, text: 'tiles the ' },
			{ at: 2000, text: 'line text' }
		],
		[
			{ at: 0, text: 'Chords have ' },
			{ at: 900, text: 'their own ' },
			{ at: 1900, text: 'timeline' }
		],
		[
			{ at: 0, text: 'A chord can ' },
			{ at: 1100, text: 'change without ' },
			{ at: 2200, text: 'a word' }
		],
		[
			{ at: 0, text: 'Mid word ' },
			{ at: 1200, text: 'changes ' },
			{ at: 2000, text: 'matter' }
		],
		[
			{ at: 0, text: 'Progress fills ' },
			{ at: 1000, text: 'the line ' },
			{ at: 2000, text: 'as it is sung' }
		],
		[
			{ at: 0, text: 'And the next ' },
			{ at: 1000, text: 'line stays ' },
			{ at: 2000, text: 'ahead' }
		]
	];

	const basicLines: Line[] = plainSegments.map((segments, index) =>
		makeLine(index * 3000, 3000, segments.map((segment) => ({ ...segment, at: 0 })))
	);

	const extendedLines: Line[] = plainSegments.map((segments, index) => makeLine(index * 3000, 3000, segments));

	const chordNames = ['C', 'G', 'Am', 'F', 'C/E', 'A#dim', 'Ebmaj7', 'G7sus4'];

	const chordLines: Line[] = plainSegments.map((segments, index) =>
		makeLine(
			index * 3000,
			3000,
			segments.map((segment, wordIndex) => ({ ...segment, chord: chordNames[(index + wordIndex) % chordNames.length] }))
		)
	);

	// Chords with no word under them (a change over a held note), an instrumental
	// line, and a chord that changes mid-segment.
	const standaloneLines: Line[] = chordLines.map((line, index) => {
		if (index === 1) {
			return makeLine(line.time, line.duration, plainSegments[1], [
				{ at: 600, chord: 'F' },
				{ at: 1600, chord: 'C/E' }
			]);
		}

		if (index === 3) {
			return { time: line.time, duration: line.duration, text: '', chords: [{ time: line.time, chord: 'Dm' }, { time: line.time + 1500, chord: 'Bb' }] };
		}

		return line;
	});

	// Short syllables under long chord names, and two chords on one syllable.
	const denseLines: Line[] = [
		makeLine(
			0,
			3000,
			[
				{ at: 0, text: 'I ' },
				{ at: 500, text: 'a ' },
				{ at: 1000, text: 'hey ' },
				{ at: 1800, text: 'oh' }
			],
			[
				{ at: 0, chord: 'G7sus4' },
				{ at: 500, chord: 'C/E' },
				{ at: 500, chord: 'A#dim' },
				{ at: 1000, chord: 'Ebmaj7' }
			]
		),
		makeLine(
			3000,
			3000,
			[
				{ at: 0, text: 'And ' },
				{ at: 700, text: 'it ' },
				{ at: 1400, text: 'holds ' },
				{ at: 2200, text: 'up' }
			],
			[
				{ at: 0, chord: 'C' },
				{ at: 700, chord: 'G7sus4' },
				{ at: 1400, chord: 'Am' },
				{ at: 2200, chord: 'F' }
			]
		)
	];

	const variants: { title: string; lyrics: Lyric }[] = [
		{ title: 'Basic', lyrics: { type: LyricFormatVersion.Basic, duration, lines: basicLines } },
		{ title: 'Extended', lyrics: { type: LyricFormatVersion.Extended, duration, lines: extendedLines } },
		{ title: 'Long names + two chords per syllable', lyrics: { type: LyricFormatVersion.Chords, duration, lines: denseLines } },
		{ title: 'Chords on every segment', lyrics: { type: LyricFormatVersion.Chords, duration, lines: chordLines } },
		{ title: 'Chords between segments + instrumental', lyrics: { type: LyricFormatVersion.Chords, duration, lines: standaloneLines } },
		{ title: 'Offset +1500ms (lyrics earlier)', lyrics: { type: LyricFormatVersion.Chords, duration, lines: chordLines, meta: { offset: 1500 } } },
		{ title: 'Offset -1500ms (lyrics later)', lyrics: { type: LyricFormatVersion.Chords, duration, lines: chordLines, meta: { offset: -1500 } } }
	];
</script>

<div class="lyric-variants">
	{#each variants as variant (variant.title)}
		<section class="variant">
			<h2>{variant.title}</h2>
			<div class="viewer">
				<BasicLyricViewer lyrics={variant.lyrics} {tick} />
			</div>
		</section>
	{/each}
</div>

<style>
	.lyric-variants {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
		gap: 1rem;
		min-height: 100vh;
		padding: 1rem;
		background: #171717;
		color: white;
	}

	.variant {
		display: flex;
		min-width: 0;
		flex-direction: column;
		min-height: calc(100vh - 2rem);
		overflow: hidden;
		border: 1px solid #444;
		border-radius: 0.5rem;
		background: #202020;
	}

	h2 {
		margin: 0;
		padding: 0.75rem 1rem;
		border-bottom: 1px solid #444;
		font-size: 1.125rem;
		text-align: center;
	}

	.viewer {
		flex: 1;
		min-height: 0;
	}

	.viewer :global(.lyric-viewer) {
		box-sizing: border-box;
		padding: 0.75rem;
	}

	.viewer :global(.lyric-line) {
		font-size: 1rem;
	}

	@media (max-width: 800px) {
		.lyric-variants {
			gap: 0.5rem;
			padding: 0.5rem;
		}

		h2 {
			padding: 0.5rem 0.25rem;
			font-size: 0.95rem;
		}
	}
</style>
