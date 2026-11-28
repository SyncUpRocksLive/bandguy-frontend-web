import type { Meta, StoryObj } from '@storybook/svelte';
import LyricViewerVariants from './LyricViewerVariants.svelte';

const meta = {
	title: 'Song Playback/Lyric Viewer Variants',
	component: LyricViewerVariants,
	args: {
		tick: 0
	},
	argTypes: {
		tick: {
			control: {
				type: 'range',
				min: 0,
				max: 24000,
				step: 100
			},
			description: 'Playback position in milliseconds'
		}
	},
	parameters: {
		layout: 'fullscreen'
	}
} satisfies Meta<typeof LyricViewerVariants>;

export default meta;
type Story = StoryObj<typeof meta>;

export const AllFormats: Story = {};
