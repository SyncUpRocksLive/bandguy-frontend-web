import { expect } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/svelte';
import SharedHeaderHarness from './SharedHeaderHarness.svelte';

const meta = {
	title: 'Navigation/Shared header versions',
	component: SharedHeaderHarness,
	parameters: {
		layout: 'fullscreen',
		docs: {
			description: {
				component:
					'Build versions live at the bottom of the slide-out navigation drawer, never in the top header bar. Signed-out users see no version values.'
			}
		}
	}
} satisfies Meta<typeof SharedHeaderHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SignedOut: Story = {
	args: {
		signedIn: false
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(await canvas.findByRole('button', { name: 'Open navigation menu' }));
		const navigation = await canvas.findByRole('navigation', { name: 'Main navigation' });
		await expect(navigation).not.toHaveTextContent('Web:');
		await expect(navigation).not.toHaveTextContent('API:');
		await expect(canvas.getByRole('banner')).not.toHaveTextContent('Web:');
	}
};

export const SignedIn: Story = {
	args: {
		signedIn: true
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(await canvas.findByRole('button', { name: 'Open navigation menu' }));
		const navigation = await canvas.findByRole('navigation', { name: 'Main navigation' });
		await expect(navigation).toHaveTextContent('Web:');
		await expect(navigation).toHaveTextContent('API: v1.2.3');
		await expect(canvas.getByRole('banner')).not.toHaveTextContent('Web:');
		await expect(canvas.getByRole('banner')).not.toHaveTextContent('API:');
	}
};
