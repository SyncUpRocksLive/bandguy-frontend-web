import type { Meta, StoryObj } from '@storybook/svelte';
import CueTrackBarStory from './CueTrackBarStory.svelte';

const meta = {
	title: 'Song Playback/Cue Track Bar (Design)',
	component: CueTrackBarStory,
	args: {
		scenario: 'default'
	},
	argTypes: {
		scenario: {
			control: 'select',
			options: ['default', 'dense', 'no-cues', 'implicit-intro', 'long-song', 'readonly']
		}
	},
	parameters: {
		layout: 'fullscreen',
		docs: {
			description: {
				component:
					'Cue markers folded into the scrub bar (ticket #5). Each cue is a thick, easy to hit needle; the section from a cue to the next is tinted with that cue colour, and the current section is highlighted. Dragging the bar (or the circle) scrubs, clicking a needle jumps exactly to the cue. This is the component used by SongView in the Jam app.'
			}
		}
	}
} satisfies Meta<typeof CueTrackBarStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
	parameters: {
		docs: {
			description: {
				story: 'Typical 3:42 song. Hovering or focusing a needle reveals its label; the active section label stays visible.'
			}
		}
	}
};

export const DenseCues: Story = {
	args: {
		scenario: 'dense'
	},
	parameters: {
		docs: {
			description: {
				story: 'Twelve cues on a 3:30 song. Only the active / hovered / focused label is drawn, so bands and lines stay readable.'
			}
		}
	}
};

export const NoCues: Story = {
	args: {
		scenario: 'no-cues'
	},
	parameters: {
		docs: {
			description: {
				story: 'Songs without a MarkerCue track keep the plain scrub behaviour with no bands or needles.'
			}
		}
	}
};

export const ImplicitIntro: Story = {
	args: {
		scenario: 'implicit-intro'
	},
	parameters: {
		docs: {
			description: {
				story: 'Cues start at 0:32; the bar adds an implicit Intro section from 0:00 until the first cue.'
			}
		}
	}
};

export const LongSong: Story = {
	args: {
		scenario: 'long-song'
	},
	parameters: {
		docs: {
			description: {
				story: 'Seven minute song — wide cue spacing, labels and bands have room to breathe.'
			}
		}
	}
};

export const ReadOnly: Story = {
	args: {
		scenario: 'readonly'
	},
	parameters: {
		docs: {
			description: {
				story: 'Guest / read-only rendering: no transport, no scrubbing, cue needles are non-interactive but still show the active section.'
			}
		}
	}
};
