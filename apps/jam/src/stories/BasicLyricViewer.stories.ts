import type { Meta, StoryObj } from '@storybook/svelte';
import { LyricFormatVersion, type Lyric } from '@shared/parsers/lyrics/Lyrics';
import BasicLyricViewer from '../Components/SongPlayback/BasicLyricViewer.svelte';

const lyrics: Lyric = {
	type: LyricFormatVersion.Basic,
	duration: 24000,
	lines: [
		{ time: 0, duration: 2000, text: 'This is lyric line 1' },
		{ time: 2000, duration: 2000, text: 'This is lyric line 2' },
		{ time: 4000, duration: 2000, text: 'This is lyric line 3' },
		{ time: 6000, duration: 2000, text: 'This is lyric line 4' },
		{ time: 8000, duration: 2000, text: 'This is lyric line 5' },
		{ time: 10000, duration: 2000, text: 'This is lyric line 6' },
		{ time: 12000, duration: 2000, text: 'This is lyric line 7' },
		{ time: 14000, duration: 2000, text: 'This is lyric line 8' },
		{ time: 16000, duration: 2000, text: 'This is lyric line 9' },
		{ time: 18000, duration: 2000, text: 'This is lyric line 10' },
		{ time: 20000, duration: 2000, text: 'This is lyric line 11' },
		{ time: 22000, duration: 2000, text: 'This is lyric line 12' }
	]
};

const meta = {
	title: 'Song Playback/Basic Lyric Viewer',
	component: BasicLyricViewer,
	args: {
		lyrics,
		tick: 0
	},
	argTypes: {
		tick: {
			control: {
				type: 'range',
				min: 0,
				max: lyrics.duration,
				step: 100
			},
			description: 'Playback position in milliseconds'
		}
	},
	parameters: {
		layout: 'fullscreen'
	}
} satisfies Meta<typeof BasicLyricViewer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const RehearsalLyrics: Story = {};
