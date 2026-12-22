import type { Meta, StoryObj } from '@storybook/svelte';
import ToastHostStory from './ToastHostStory.svelte';

const meta = {
	title: 'Shared/Toast Host',
	component: ToastHostStory,
	parameters: {
		layout: 'fullscreen',
		docs: {
			description: {
				component:
					'Validation/save failures must never fail silently. `@shared/ui/stores/Toasts.svelte` queues messages and `ToastHost` renders them bottom-right with `aria-live`; used by the Mixing Room when a track cannot be saved.'
			}
		}
	}
} satisfies Meta<typeof ToastHostStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ErrorAndWarning: Story = {};
