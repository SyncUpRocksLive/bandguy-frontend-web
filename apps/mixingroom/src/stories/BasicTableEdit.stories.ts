import type { Meta, StoryObj } from '@storybook/svelte';
import { expect } from 'storybook/test';
import BasicTableEdit from '../../../mixingroom/src/Components/BasicTableEdit.svelte';

interface Row {
	id: number;
	name: string;
	duration: string;
	created: string;
}

const items: Row[] = [
	{ id: 1, name: 'Ho Hey (The Lumineers)', duration: '03:30', created: '12/22/2026' },
	{ id: 2, name: 'One', duration: '04:26', created: '12/22/2026' },
	{ id: 3, name: 'Rock On', duration: '', created: '12/22/2026' }
];

const config = {
	columns: [
		{ key: 'name', header: 'Song Name', width: '2fr', display: (row: Row) => row.name, searchable: true },
		{ key: 'duration', header: 'Duration', width: '0.75fr', display: (row: Row) => row.duration },
		{ key: 'created', header: 'Created', width: '1fr', display: (row: Row) => row.created }
	],
	getItemId: (row: Row) => row.id,
	searchPlaceholder: 'Search songs...'
};

const meta = {
	title: 'Mixing Room/Tables',
	component: BasicTableEdit,
	parameters: {
		layout: 'fullscreen'
	},
	args: {
		items,
		config,
		onopen: () => {}
	}
} satisfies Meta<typeof BasicTableEdit>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SongLibraryTable: Story = {
	play: async ({ canvas, userEvent }) => {
		const search = await canvas.findByPlaceholderText('Search songs...');
		await userEvent.type(search, 'rock');
		await expect(canvas.queryByText('Ho Hey (The Lumineers)')).toBeNull();
		await expect(await canvas.findByText('Rock On')).toBeVisible();
	}
};
