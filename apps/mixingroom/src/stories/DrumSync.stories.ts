import type { Meta, StoryObj } from '@storybook/svelte';
import DrumSyncStory from './DrumSyncStory.svelte';

const meta = {
	title: 'Mixing Room/Drum Sync Panel',
	component: DrumSyncStory,
	args: {
		positionMs: 34_000
	},
	argTypes: {
		positionMs: {
			control: {
				type: 'range',
				min: 0,
				max: 64_000,
				step: 100
			},
			description: 'Playhead position in milliseconds'
		}
	},
	parameters: {
		layout: 'fullscreen'
	}
} satisfies Meta<typeof DrumSyncStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
