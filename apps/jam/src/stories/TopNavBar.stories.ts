import { expect, userEvent } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/svelte';
import HeaderStoryHarness from './HeaderStoryHarness.svelte';

const meta = {
	title: 'Navigation/Top Nav and Bandmates',
	component: HeaderStoryHarness,
	args: {
		scenario: 'host-bandmates'
	},
	parameters: {
		layout: 'fullscreen',
		docs: {
			description: {
				component:
					'Header stories for host and guest connection status, local identity, and bandmate rosters. Open the status control to inspect the panel.'
			}
		}
	}
} satisfies Meta<typeof HeaderStoryHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

export const HostWaiting: Story = {
	args: {
		scenario: 'host-empty'
	},
	parameters: {
		docs: {
			description: {
				story: 'An idle host sees a clear waiting status and an empty bandmate list.'
			}
		}
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(await canvas.findByRole('button', { name: 'Host status menu' }));
		await expect(canvas.getByText('P C Leader')).toBeInTheDocument();
		await expect(canvas.getByText('No bandmates connected')).toBeInTheDocument();
		await userEvent.click(canvas.getByRole('button', { name: 'Close' }));

		await userEvent.click(canvas.getByRole('button', { name: 'Open navigation menu' }));
		const navigation = await canvas.findByRole('navigation', { name: 'Main navigation' });
		await expect(navigation).toHaveTextContent('JAM ROOM');
		await expect(navigation).toHaveTextContent('MIXING ROOM');
		await expect(navigation).toHaveTextContent('< BACK');

		await userEvent.click(canvas.getByRole('button', { name: 'Close navigation drawer' }));
		await expect(canvas.getByRole('button', { name: 'Open navigation menu' })).toHaveAttribute('aria-expanded', 'false');
	}
};

export const HostWithBandmates: Story = {
	args: {
		scenario: 'host-bandmates'
	},
	parameters: {
		docs: {
			description: {
				story:
					'The host sees the public name and role, can kick other connections, and does not hide a second connection belonging to the same account.'
			}
		}
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(await canvas.findByRole('button', { name: 'Host status menu' }));
		await expect(canvas.getByText('P C Leader')).toBeInTheDocument();
		await expect(canvas.getByText('P C (Player)')).toBeInTheDocument();
		await expect(canvas.getByRole('button', { name: 'Kick P C out of band' })).toBeInTheDocument();
		await expect(canvas.getByRole('button', { name: 'Kick Alex out of band' })).toBeInTheDocument();
	}
};

export const GuestConnected: Story = {
	args: {
		scenario: 'guest-connected'
	},
	parameters: {
		docs: {
			description: {
				story: 'A connected guest sees their own name and role, plus the host and other bandmates.'
			}
		}
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(await canvas.findByRole('button', { name: 'Guest status menu' }));
		await expect(canvas.getByText('P C Player')).toBeInTheDocument();
		await expect(canvas.getByText('Host (Leader)')).toBeInTheDocument();
		await expect(canvas.queryByText('P C (Player)')).not.toBeInTheDocument();
		await expect(canvas.getByRole('button', { name: 'Leave band' })).toBeInTheDocument();
	}
};

export const GuestWaitingForHost: Story = {
	args: {
		scenario: 'guest-waiting'
	},
	parameters: {
		docs: {
			description: {
				story: 'A guest waiting for the host sees the offline state and an empty bandmate list.'
			}
		}
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(await canvas.findByRole('button', { name: 'Guest status menu' }));
		await expect(canvas.getByText('P C Player')).toBeInTheDocument();
		await expect(canvas.getByText('No bandmates connected')).toBeInTheDocument();
	}
};
