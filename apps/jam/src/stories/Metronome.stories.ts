import type { Meta, StoryObj } from '@storybook/svelte';
import MetronomeStory from './MetronomeStory.svelte';

const meta = {
	title: 'Song Playback/Metronome',
	component: MetronomeStory,
	args: {
		mode: 'drummer'
	},
	argTypes: {
		mode: {
			control: 'select',
			options: ['drummer', 'tablet', 'phone']
		}
	},
	parameters: {
		layout: 'fullscreen'
	}
} satisfies Meta<typeof MetronomeStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Drummer: Story = {};

export const Tablet: Story = {
	args: {
		mode: 'tablet'
	}
};

export const Phone: Story = {
	args: {
		mode: 'phone',
		initialTime: 47000
	}
};
