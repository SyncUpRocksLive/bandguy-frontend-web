<script lang="ts">
	import { tick } from 'svelte';
	import Icon from './Icon.svelte';
	import QuotaError from './QuotaError.svelte';

	// TODO: 
	// - Use keyboard events for save/cancel in edit mode, and maybe for delete confirmation as well. Also, navigating the list with arrow keys would be a nice enhancement for power users.
	// - lock down create/delete while editing selected item. prevent clicking other items while editing. Force to save/cancel.

	// Generic types
	export interface ColumnDefinition<T> {
		key: string;
		header: string;
		width?: string;
		editable?: boolean;
		display?: (item: T) => string;
		render?: (item: T, isEditing: boolean, value: any, onChange: (value: any) => void) => any;
		searchable?: boolean;
	}

	export interface TableConfig<T> {
		columns: ColumnDefinition<T>[];
		searchPlaceholder?: string;
		createButtonText?: string;
		deleteButtonText?: string;
		confirmDeleteMessage?: (item: T) => string;
		confirmExportMessage?: (item: T) => string;
		getItemId: (item: T) => string | number;
		getItemDisplayName?: (item: T) => string;
		allowEditing?: boolean;
	}

	// Component props
	interface Props<T> {
		items: T[];
		config: TableConfig<T>;
		loading?: boolean;
		error?: string | null;
		selectedItem?: T | null;
		onselect?: (item: T) => void;
		oncreate?: () => void;
		ondelete?: (item: T) => void;
		onsave?: (item: T, changes: Record<string, any>) => void;
		oncancel?: (item: T) => void;
		onclone?: (item: T) => void;
		onopen?: (item: T) => void;
		onexport?: (item: T) => void;
	}

	let {
		items = $bindable(),
		config,
		loading = $bindable(),
		error = $bindable(),
		selectedItem = $bindable(),
		onselect,
		oncreate,
		ondelete,
		onsave,
		oncancel,
		onclone,
		onopen,
		onexport
	}: Props<any> = $props();

	// Internal state
	let searchQuery = $state('');
	let editingItemId: string | number | null = $state(null);
	let editingValues: Record<string, any> = $state({});
	let showDeleteConfirm = $state(false);
	let itemToDelete: any = $state(null);
	let showExportConfirm = $state(false);
	let itemToExport: any = $state(null);

	// Filter items based on search query
	let filteredItems = $derived(items.filter(item => {
		if (!searchQuery) return true;
		return config.columns
			.filter(col => col.searchable !== false)
			.some(col => {
				const value = col.display ? col.display(item) : (item as any)[col.key];
				return value?.toString().toLowerCase().includes(searchQuery.toLowerCase());
			});
	}));

	// Grid template columns
	let gridTemplateColumns = $derived(config.columns.map(col => col.width || '1fr').join(' ') + ' .7fr');

	function selectItem(item: any) {
		selectedItem = item;
		onselect?.(item);
		editingItemId = null;
		editingValues = {};
	}

	function handleCreate() {
		oncreate?.();
	}

	function handleDeleteClick(item: any) {
		console.log('Delete clicked for item:', item);
		itemToDelete = item;

		if (itemToDelete.id < 0) {
			ondelete?.(itemToDelete);
			itemToDelete = null;
			return;
		}

		showDeleteConfirm = true;
	}

	function confirmDelete() {
		console.log('Delete confirmed for item:', itemToDelete);
		if (itemToDelete) {
			ondelete?.(itemToDelete);
			showDeleteConfirm = false;
			itemToDelete = null;
		}
	}

	function cancelDelete() {
		showDeleteConfirm = false;
		itemToDelete = null;
	}

	function handleExportClick(item: any) {
		itemToExport = item;
		showExportConfirm = true;
	}

	function confirmExport() {
		if (itemToExport) onexport?.(itemToExport);
		cancelExport();
	}

	function cancelExport() {
		showExportConfirm = false;
		itemToExport = null;
	}

	export async function startEdit(item: any) {
		if (selectedItem !== item) {
			selectItem(item);
		}

		editingItemId = config.getItemId(item);
		editingValues = {};
		config.columns.forEach(col => {
			if (col.editable) {
				editingValues[col.key] = (item as any)[col.key];
			}
		});

		// wait for DOM to update
		await tick();

		const input = document.querySelector<HTMLInputElement>('.table-content .table-row.selected .data-cell input.edit-input');
		console.log('Focusing input for item:', item, input);
		input?.focus();
		input?.select();
	}

	function cancelEdit() {
		const wasEditingItemId = editingItemId;
		editingItemId = null;
		editingValues = {};
		oncancel?.(items.find(item => config.getItemId(item) === wasEditingItemId));
	}

	function saveEdit() {
		if (editingItemId === null) return;
		const item = items.find(item => config.getItemId(item) === editingItemId);
		if (item) {
			onsave?.(item, editingValues);
		}

		editingItemId = null;
		editingValues = {};
	}

	function updateEditingValue(key: string, value: any) {
		editingValues[key] = value;
	}

	function cellText(item: any, col: ColumnDefinition<any>): string {
		const value = col.display ? col.display(item) : item?.[col.key];
		if (value === null || value === undefined) return '';
		return String(value).trim();
	}

	function handleKeyDown(e: KeyboardEvent) {
		if (e.key === 'Enter') {
			saveEdit();
		} else if (e.key === 'Escape') {
			cancelEdit();
		}
	}

</script>

<div class="table-container">
	<section class="table-header">
		<div class="header-controls">
			<div class="search-section">
				<input
					type="text"
					placeholder={config.searchPlaceholder || "Search..."}
					bind:value={searchQuery}
					class="search-input"
				/>
			</div>
			<div class="action-buttons">
				<button class="btn btn-create" onclick={handleCreate}>
					{config.createButtonText || 'Create New'}
				</button>
				<button
					class="btn btn-delete"
					onclick={() => selectedItem && handleDeleteClick(selectedItem)}
					disabled={!selectedItem}
				>
					{config.deleteButtonText || 'Delete'}
				</button>
			</div>
		</div>
	</section>

	<section class="table-content">
		{#if loading}
			<p>Loading...</p>
		{:else if error}
			<QuotaError {error} />
		{:else if items.length === 0}
			<p>No items found.</p>
		{:else}
			<div class="table-grid" style="grid-template-columns: {gridTemplateColumns}">
				<!-- Header row -->
				{#each config.columns as col}
					<div class="header-cell">{col.header}</div>
				{/each}
				<div class="header-cell">Actions</div>

				<!-- Data rows -->
				{#each filteredItems as item (config.getItemId(item))}
					{@const itemId = config.getItemId(item)}
					{@const isEditing = editingItemId === itemId}
					{@const isSelected = selectedItem && config.getItemId(selectedItem) === itemId}

					<div class="table-row" class:selected={isSelected} onclick={() => !isEditing && selectItem(item)} >
						{#each config.columns as col, idx}
							<div class="data-cell" class:first-cell={idx === 0}>
								{#if isEditing && col.editable}
									{#if col.render}
										{@html col.render(item, isEditing, editingValues[col.key], (value) => updateEditingValue(col.key, value))}
									{:else}
										<input
											type="text"
											value={editingValues[col.key] || ''}
											oninput={(e) => updateEditingValue(col.key, (e.target as HTMLInputElement).value)}
											onkeydown={handleKeyDown}
											onclick={(e) => e.stopPropagation()}
											class="edit-input"
										/>
									{/if}
								{:else if cellText(item, col)}
									<span class="cell-text" title={cellText(item, col)}>{cellText(item, col)}</span>
								{:else}
									<span class="cell-text empty-value" aria-hidden="true">&mdash;</span>
								{/if}
							</div>
						{/each}

						<div class="data-cell actions-cell last-cell">
							{#if isEditing}
								<div class="edit-actions" onclick={(e) => e.stopPropagation()}>
									<button class="btn-small btn-save" onclick={saveEdit} title="Save" aria-label="Save"><Icon name="save" /></button>
									<button class="btn-small btn-cancel" onclick={cancelEdit} title="Cancel" aria-label="Cancel"><Icon name="cancel" /></button>
								</div>
							{:else}
								{#if config.allowEditing}
								<button
									class="btn-small btn-edit"
									onclick={(e) => { e.stopPropagation(); startEdit(item); }}
									title="Edit"
									aria-label="Edit"><Icon name="edit" /></button>
								{/if}
								{#if onclone}
									<button
										class="btn-small btn-edit"
										onclick={(e) => { e.stopPropagation(); onclone(item); }}
										title="Clone"
										aria-label="Clone"><Icon name="clone" /></button>
								{/if}
								{#if onopen}
									<button
										class="btn-small btn-edit"
										onclick={(e) => { e.stopPropagation(); onopen(item); }}
										title="Open"
										aria-label="Open"><Icon name="open" /></button>
								{/if}
								{#if onexport}
									<button
										class="btn-small btn-edit"
										onclick={(e) => { e.stopPropagation(); handleExportClick(item); }}
										title="Export"
										aria-label="Export"><Icon name="download" /></button>
								{/if}
							{/if}
						</div>
					</div>
				{/each}
			</div>
		{/if}
	</section>

	{#if showDeleteConfirm}
		<div class="modal-overlay" onclick={cancelDelete}>
			<div class="modal-dialog" onclick={(e) => e.stopPropagation()}>
				<h4>Delete Item?</h4>
				<p>
					{config.confirmDeleteMessage ?
						config.confirmDeleteMessage(itemToDelete) :
						`Are you sure you want to delete "${config.getItemDisplayName ? config.getItemDisplayName(itemToDelete) : 'this item'}"?`
					}
				</p>
				<div class="modal-buttons">
					<button class="btn btn-danger" onclick={confirmDelete}>Delete</button>
					<button class="btn btn-secondary" onclick={cancelDelete}>Cancel</button>
				</div>
			</div>
		</div>
	{/if}

	{#if showExportConfirm}
		<div class="modal-overlay" onclick={cancelExport}>
			<div class="modal-dialog" onclick={(e) => e.stopPropagation()}>
				<h4>Export To Zip?</h4>
				<p>
					{config.confirmExportMessage ?
						config.confirmExportMessage(itemToExport) :
						'This downloads a zip archive of the item.'
					}
				</p>
				<div class="modal-buttons">
					<button class="btn btn-primary" onclick={confirmExport}>Yes</button>
					<button class="btn btn-secondary" onclick={cancelExport}>No</button>
				</div>
			</div>
		</div>
	{/if}
</div>

<style>
	.table-container {
		display: flex;
		flex-direction: column;
		height: 100%;
	}

	.table-header {
		flex-shrink: 0;
		margin-bottom: 1.5rem;
	}

	.header-controls {
		display: flex;
		gap: 2rem;
		align-items: center;
		justify-content: space-between;
	}

	.search-section {
		flex: 1;
		max-width: 300px;
	}

	.action-buttons {
		display: flex;
		gap: 0.75rem;
	}

	.btn {
		padding: 0.5rem 1rem;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		background-color: var(--ed-bg-sunken);
		cursor: pointer;
		font-size: 0.9rem;
		transition: background-color 0.2s, border-color 0.2s;
	}

	.btn:hover:not(:disabled) {
		background-color: var(--ed-bg-hover);
		border-color: var(--ed-text-faint);
	}

	.btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.btn-create {
		background-color: var(--ed-success);
		color: var(--ed-on-color);
		border-color: var(--ed-success);
	}

	.btn-create:hover {
		background-color: var(--ed-success-hover);
		border-color: var(--ed-success-hover);
	}

	.btn-delete {
		background-color: var(--ed-danger-strong);
		color: var(--ed-on-color);
		border-color: var(--ed-danger-strong);
	}

	.btn-delete:hover:not(:disabled) {
		background-color: var(--ed-danger);
		border-color: var(--ed-danger);
	}

	.btn-danger {
		background-color: var(--ed-danger-strong);
		color: var(--ed-on-color);
		border-color: var(--ed-danger-strong);
	}

	.btn-danger:hover {
		background-color: var(--ed-danger);
	}

	.btn-secondary {
		background-color: var(--ed-accent);
		color: var(--ed-on-color);
		border-color: var(--ed-accent);
	}

	.btn-secondary:hover {
		background-color: var(--ed-accent-hover);
	}

	.search-input {
		width: 100%;
		padding: 0.5rem 1rem;
		border: 1px solid var(--ed-border);
		border-radius: 6px;
		font-size: 1rem;
		background-color: var(--ed-input-bg);
	}

	.search-input:focus {
		outline: none;
		border-color: var(--ed-accent);
		box-shadow: 0 0 0 3px var(--ed-accent-soft);
	}

	.table-content {
		flex: 1;
		overflow-y: auto;
		min-height: 0;
	}

	.table-grid {
		display: grid;
		gap: 0.35rem 0;
		align-items: center;
		grid-auto-rows: minmax(2.9rem, max-content);
	}

	.table-row {
		display: contents;
	}

	.table-row:hover .data-cell {
		background-color: var(--ed-bg-hover);
	}

	.table-row.selected .data-cell {
		background-color: var(--ed-accent-soft);
		border-color: var(--ed-accent);
	}

	.header-cell {
		display: flex;
		align-items: center;
		min-height: 2.9rem;
		padding: 0.45rem 0.75rem;
		font-weight: 600;
		background-color: var(--ed-bg-alt);
		border: 1px solid var(--ed-border);
		border-radius: 4px;
	}

	.data-cell {
		display: flex;
		align-items: center;
		min-height: 2.9rem;
		padding: 0.45rem 0.75rem;
		border: 1px solid var(--ed-border-subtle);
		transition: background-color 0.2s;
		overflow: hidden;
	}

	.cell-text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.empty-value {
		color: var(--ed-text-faint);
	}

	/* First cell in row - left rounded corners */
	.data-cell.first-cell {
		border-radius: 6px 0 0 6px;
	}

	/* Last cell in row - right rounded corners */
	.data-cell.last-cell {
		border-radius: 0 6px 6px 0;
	}

	.actions-cell {
		justify-content: flex-end;
		gap: 0.25rem;
	}

	.edit-input {
		width: 100%;
		padding: 0.3rem 0.5rem;
		border: 1px solid var(--ed-accent);
		border-radius: 3px;
		font-size: 0.9rem;
	}

	.edit-input:focus {
		outline: none;
		box-shadow: 0 0 0 2px var(--ed-accent-soft);
	}

	.edit-actions {
		display: flex;
		gap: 0.3rem;
		justify-content: flex-end;
	}

	.btn-small {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.75rem;
		height: 1.75rem;
		padding: 0;
		border: 1px solid var(--ed-border);
		border-radius: 3px;
		background-color: var(--ed-bg-sunken);
		cursor: pointer;
		transition: background-color 0.2s;
	}

	.btn-small:hover {
		background-color: var(--ed-bg-hover);
	}

	.btn-save {
		background-color: var(--ed-success);
		color: var(--ed-on-color);
		border-color: var(--ed-success);
	}

	.btn-save:hover {
		background-color: var(--ed-success-hover);
	}

	.btn-cancel {
		background-color: var(--ed-danger-strong);
		color: var(--ed-on-color);
		border-color: var(--ed-danger-strong);
	}

	.btn-cancel:hover {
		background-color: var(--ed-danger);
	}

	.btn-edit {
		background-color: var(--ed-accent);
		color: var(--ed-on-color);
		border-color: var(--ed-accent);
	}

	.btn-edit:hover {
		background-color: var(--ed-accent-hover);
	}

	.modal-overlay {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background-color: var(--ed-overlay);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1000;
	}

	.modal-dialog {
		background-color: var(--ed-bg);
		border-radius: 8px;
		padding: 2rem;
		box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
		max-width: 400px;
		width: 90%;
		z-index: 1001;
		position: relative;
		pointer-events: auto;
	}

	.modal-dialog h4 {
		margin: 0 0 1rem 0;
		color: var(--ed-text);
	}

	.modal-dialog p {
		margin: 0 0 1.5rem 0;
		color: var(--ed-text-muted);
	}

	.modal-buttons {
		display: flex;
		gap: 1rem;
		justify-content: flex-end;
	}
</style>
