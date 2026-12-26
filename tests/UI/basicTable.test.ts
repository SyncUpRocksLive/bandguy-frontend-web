import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import BasicTableEdit, {
	type TableConfig
} from '../../apps/mixingroom/src/Components/BasicTableEdit.svelte';

interface Row {
	id: number;
	name: string;
	duration: string;
}

const config: TableConfig<Row> = {
	columns: [
		{ key: 'name', header: 'Name', display: (row) => row.name },
		{ key: 'duration', header: 'Duration', display: (row) => row.duration }
	],
	getItemId: (row) => row.id,
	allowEditing: true
};

const items: Row[] = [
	{ id: 1, name: 'Rock Song', duration: '3:45' },
	{ id: 2, name: 'Empty Duration', duration: '' }
];

function renderTable() {
	return render(BasicTableEdit, {
		props: { items, config, onopen: () => {} }
	});
}

describe('BasicTableEdit', () => {
	it('renders an empty-cell placeholder instead of a blank cell', () => {
		const { body } = renderTable();

		expect(body).toContain('Rock Song');
		expect(body.match(/&mdash;|—/gu)).toHaveLength(1);
	});

	it('uses one SVG icon per action instead of mixed glyphs', () => {
		const { body } = renderTable();

		expect(body.match(/<svg/gu)).toHaveLength(items.length * 2);
		expect(body).toContain('aria-label="Edit"');
		expect(body).toContain('aria-label="Open"');
		expect(body).not.toMatch(/[✓✕✎📄📂]/u);
	});
});
