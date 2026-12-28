import type { Meta, StoryObj } from '@storybook/svelte';
import RichLyricEditorStory from './RichLyricEditorStory.svelte';

const meta = {
	title: 'Mixing Room/Rich Lyric Editor',
	component: RichLyricEditorStory,
	args: {
		positionMs: 3_500
	},
	argTypes: {
		positionMs: {
			control: {
				type: 'range',
				min: 0,
				max: 14_000,
				step: 50
			},
			description: 'Song position in milliseconds'
		}
	},
	parameters: {
		layout: 'fullscreen'
	}
} satisfies Meta<typeof RichLyricEditorStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
