import type { Meta, StoryObj } from '@storybook/svelte';
import MarkerCueEditorStory from './MarkerCueEditorStory.svelte';

const meta = {
	title: 'Mixing Room/Marker Cue Editor',
	component: MarkerCueEditorStory,
	args: {
		scenario: 'empty'
	},
	argTypes: {
		scenario: {
			control: 'select',
			options: ['no-track', 'no-cues', 'empty', 'seeded']
		}
	},
	parameters: {
		layout: 'fullscreen'
	}
} satisfies Meta<typeof MarkerCueEditorStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoCueTrack: Story = {
	args: {
		scenario: 'no-track'
	}
};

export const EmptyCueTrack: Story = {
	args: {
		scenario: 'empty'
	}
};

export const ExistingTracksWithoutCues: Story = {
	args: {
		scenario: 'no-cues'
	}
};

export const ExistingCues: Story = {
	args: {
		scenario: 'seeded'
	}
};
