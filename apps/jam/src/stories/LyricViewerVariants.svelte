<script lang="ts">
	import type { Line, Lyric, Word } from '@shared/parsers/lyrics/Lyrics';
	import { LyricFormatVersion } from '@shared/parsers/lyrics/Lyrics';
	import BasicLyricViewer from '../Components/SongPlayback/BasicLyricViewer.svelte';

	interface Props {
		tick: number;
	}

	let { tick }: Props = $props();

	const duration = 24000;
	const basicLines: Line[] = Array.from({ length: 12 }, (_, index) => ({
		time: index * 2000,
		duration: 2000,
		text: `This is lyric line ${index + 1}`
	}));
	const chords = ['C', 'G', 'Am', 'F'];

	function createWords(line: Line, includeChords = false): Word[] {
		const tokens = line.text.split(' ');
		const wordDuration = line.duration / tokens.length;

		return tokens.map((text, index) => ({
			time: line.time + index * wordDuration,
			duration: wordDuration,
			text,
			...(includeChords ? { chord: chords[index % chords.length] } : {})
		}));
	}

	const variants: { title: string; lyrics: Lyric }[] = [
		{
			title: 'Basic',
			lyrics: {
				type: LyricFormatVersion.Basic,
				duration,
				lines: basicLines
			}
		},
		{
			title: 'Extended',
			lyrics: {
				type: LyricFormatVersion.Extended,
				duration,
				lines: basicLines.map(line => ({ ...line, words: createWords(line) }))
			}
		},
		{
			title: 'Chords',
			lyrics: {
				type: LyricFormatVersion.Chords,
				duration,
				lines: basicLines.map(line => ({ ...line, words: createWords(line, true) }))
			}
		}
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
		grid-template-columns: repeat(3, minmax(0, 1fr));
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
