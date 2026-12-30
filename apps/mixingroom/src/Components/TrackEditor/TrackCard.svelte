<script lang="ts">
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import { isAudioTrack } from '@shared/parsers/tracks/AudioTrack';
	import { isGlobalCueTrack, MARKER_CUE_TRACK_FORMAT } from '@shared/parsers/tracks/MarkerCueTrack';
	import { isDrumTabTrack } from '@shared/parsers/tracks/DrumTabTrack';

	interface Props {
		track: Track;
		isSelected?: boolean;
		isPinned?: boolean;
		monitorable?: boolean;
		onselect?: () => void;
		ontogglepin?: () => void;
		ondelete?: () => void;
		onrename?: (name: string) => void;
	}

	const {
		track,
		isSelected = false,
		isPinned = false,
		monitorable = true,
		onselect,
		ontogglepin,
		ondelete,
		onrename
	}: Props = $props();

	let renaming = $state(false);
	let draftName = $state('');

	const displayName = $derived(isGlobalCueTrack(track) ? 'Cue' : track.name);
	const canRename = $derived(!isGlobalCueTrack(track));

	function trackIcon(track: Track): string[] {
		const format = track.format?.toLowerCase();

		if (isDrumTabTrack(track)) return [
			'M2.5 5.5h11v4.5h-11z',
			'M4 5.5 8 2.5l4 3',
			'M5.5 10v3M10.5 10v3'
		];
		if (isAudioTrack(track)) return [
			'M2.5 6.5h2l2.5-2.5v8l-2.5-2.5h-2v-3Z',
			'M9.5 5.5a3.5 3.5 0 0 1 0 5',
			'M11.5 3.5a6 6 0 0 1 0 9'
		];
		if (format === MARKER_CUE_TRACK_FORMAT.toLowerCase()) return ['M4 14V2.5h7.5l-1.5 3 1.5 3H4'];
		if (format === 'text') return [
			'M4 1.5h5l3 3v10H4z',
			'M9 1.5v3h3',
			'M6 7h4',
			'M6 9.5h4',
			'M6 12h2.5'
		];
		if (format === 'metronome') return ['M6 2h4l2.5 12h-9L6 2Z', 'M4.5 11h7', 'M9.5 4.5 5.5 9.5'];
		if (format === 'lyric') return [
			'M6 3a2 2 0 0 1 4 0v5a2 2 0 0 1-4 0V3Z',
			'M4 7.5a4 4 0 0 0 8 0',
			'M8 11.5v3',
			'M6 14.5h4'
		];
		if (format === 'tab') return ['M2 3h12v10H2z', 'M7 3v10', 'M2 7h12', 'M2 10h12'];

		return [
			'M6.5 12V3.5l6-1.5v8',
			'M6.5 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
			'M12.5 10a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z'
		];
	}

	function formatBadgeClass(format: string): string {
		return `format-badge format-${format.toLowerCase()}`;
	}

	function handleDelete(e: Event) {
		e.stopPropagation();
		ondelete?.();
	}

	function handleTogglePin(e: Event) {
		e.stopPropagation();
		ontogglepin?.();
	}

	function startRename(e: Event) {
		e.stopPropagation();
		if (!canRename) return;
		draftName = track.name;
		renaming = true;
	}

	function commitRename() {
		if (!renaming) return;
		renaming = false;
		const name = draftName.trim();
		if (name && name !== track.name) onrename?.(name);
	}

	function cancelRename() {
		renaming = false;
		draftName = '';
	}

	function handleRenameKeydown(event: KeyboardEvent) {
		if (event.key === 'Enter') {
			event.preventDefault();
			commitRename();
			return;
		}
		if (event.key === 'Escape') {
			event.preventDefault();
			cancelRename();
		}
	}

	function focusAndSelect(node: HTMLInputElement) {
		node.focus();
		node.select();
	}
</script>

<div class="track-card" class:selected={isSelected} onclick={onselect}>
	<div class="track-content">
		<div class="track-icon" aria-hidden="true">
			<svg viewBox="0 0 16 16">
				{#each trackIcon(track) as path}
					<path d={path} />
				{/each}
			</svg>
		</div>
		<div class="track-info">
			{#if renaming}
				<input
					class="rename-input"
					bind:value={draftName}
					{@attach focusAndSelect}
					aria-label={`Rename ${displayName}`}
					maxlength="80"
					onclick={(event) => event.stopPropagation()}
					onblur={commitRename}
					onkeydown={handleRenameKeydown}
				/>
			{:else}
				<div class="track-name-row">
					{#if canRename}
						<button
							type="button"
							class="btn-rename"
							title="Rename track"
							aria-label={`Rename ${displayName}`}
							onclick={startRename}
						>
							<svg viewBox="0 0 16 16" aria-hidden="true">
								<path d="M11.7 1.3a1 1 0 0 1 1.4 0l1.6 1.6a1 1 0 0 1 0 1.4l-8.8 8.8-3.5.9.9-3.5 8.4-8.4Z" />
								<path d="m10.4 2.6 3 3" />
							</svg>
						</button>
					{/if}
					<div class="track-name" title={displayName}>{displayName}</div>
				</div>
			{/if}
			<div class="track-meta">
				<span class="track-type">{track.type}</span>
				<span class={formatBadgeClass(track.format)}>{track.format}</span>
			</div>
		</div>
	</div>
	{#if monitorable}
		<button
			type="button"
			class="btn-pin"
			class:pinned={isPinned}
			title={isPinned ? 'Mute in monitor' : 'Unmute in monitor'}
			aria-label={isPinned ? `Mute ${displayName} in monitor` : `Unmute ${displayName} in monitor`}
			aria-pressed={isPinned}
			onclick={handleTogglePin}
		>
			<svg viewBox="0 0 16 16" aria-hidden="true">
				<path d="M2.5 8a5.5 5.5 0 0 1 11 0" />
				<path d="M2.5 8v3.5H5V8H2.5Z" />
				<path d="M11 8v3.5h2.5V8H11Z" />
			</svg>
		</button>
	{/if}
	<button
		type="button"
		class="btn-delete"
		title="Delete track"
		onclick={handleDelete}
		aria-label="Delete {displayName}"
	>
		<svg viewBox="0 0 16 16" aria-hidden="true">
			<path d="M3 4.5h10" />
			<path d="M5.5 4.5V3h5v1.5" />
			<path d="M4.5 4.5 5.1 14h5.8l.6-9.5" />
			<path d="M6.7 7v4M9.3 7v4" />
		</svg>
	</button>
</div>

<style>
	.track-card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 2px;
		padding: 10px 8px 10px 12px;
		background-color: var(--ed-bg);
		border-bottom: 1px solid var(--ed-border-subtle);
		cursor: pointer;
		transition: all 0.2s;
		border-left: 4px solid transparent;
	}

	.track-card:hover {
		background-color: var(--ed-bg-hover);
	}

	.track-card.selected {
		background-color: var(--ed-accent-soft);
		border-left-color: var(--ed-accent);
	}

	.track-content {
		display: flex;
		align-items: center;
		gap: 8px;
		flex: 1;
		min-width: 0;
	}

	.track-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 16px;
		height: 16px;
		color: var(--ed-text-muted);
	}

	.track-icon svg {
		width: 14px;
		height: 14px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.track-card.selected .track-icon {
		color: var(--ed-accent);
	}

	.track-info {
		flex: 1;
		min-width: 0;
	}

	.track-name-row {
		display: flex;
		align-items: center;
		gap: 3px;
		min-width: 0;
	}

	.track-name {
		flex: 1;
		font-size: 14px;
		font-weight: 500;
		color: var(--ed-text);
		margin: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.rename-input {
		width: 100%;
		min-width: 0;
		padding: 2px 4px;
		border: 1px solid var(--ed-accent);
		border-radius: 3px;
		background: var(--ed-bg);
		color: var(--ed-text);
		font: inherit;
		font-size: 14px;
	}

	.btn-rename {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 18px;
		height: 18px;
		padding: 0;
		border: 1px solid transparent;
		border-radius: 3px;
		background: transparent;
		color: var(--ed-text-faint);
		cursor: pointer;
		opacity: 0.5;
		transition:
			opacity 0.15s,
			background 0.15s,
			border-color 0.15s,
			color 0.15s,
			transform 0.08s;
	}

	.btn-rename svg {
		width: 11px;
		height: 11px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.track-card:hover .btn-rename,
	.track-card.selected .btn-rename {
		opacity: 1;
		color: var(--ed-text-muted);
	}

	.btn-rename:hover {
		background: var(--ed-bg-sunken);
		border-color: var(--ed-border);
		color: var(--ed-accent);
	}

	.btn-rename:active {
		transform: scale(0.92);
		background: var(--ed-accent-soft);
	}

	.btn-rename:focus-visible {
		outline: 2px solid var(--ed-accent);
		outline-offset: 1px;
	}

	.track-meta {
		display: flex;
		gap: 6px;
		align-items: center;
		font-size: 12px;
		margin-top: 3px;
	}

	.track-type {
		color: var(--ed-text-muted);
		padding: 2px 8px;
		background-color: var(--ed-bg-sunken);
		border-radius: 2px;
	}

	.format-badge {
		padding: 2px 8px;
		border-radius: 12px;
		font-weight: 500;
		text-transform: capitalize;
	}

	.format-audio {
		background-color: var(--ed-accent-soft);
		color: var(--ed-accent-hover);
	}

	.format-metronome {
		background-color: var(--ed-warning-bg);
		color: var(--ed-warning-strong);
	}

	.format-lyric {
		background-color: var(--ed-accent-soft);
		color: var(--ed-accent);
	}

	.format-tab {
		background-color: var(--ed-accent-soft);
		color: var(--ed-accent);
	}

	.btn-pin {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 24px;
		height: 24px;
		padding: 0;
		margin-left: 2px;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		background: var(--ed-bg-sunken);
		color: var(--ed-text-muted);
		cursor: pointer;
		opacity: 0.6;
		transition:
			opacity 0.15s,
			background 0.15s,
			border-color 0.15s,
			box-shadow 0.15s,
			color 0.15s,
			transform 0.15s;
	}

	.btn-pin svg {
		width: 13px;
		height: 13px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.btn-pin:hover {
		opacity: 1;
		color: var(--ed-accent);
		border-color: var(--ed-text-muted);
	}

	.btn-pin.pinned {
		opacity: 1;
		color: var(--ed-accent);
		border-color: var(--ed-accent);
		background: var(--ed-accent-soft);
		box-shadow:
			0 1px 2px rgb(0 0 0 / 25%),
			inset 0 -1px 0 rgb(0 0 0 / 15%);
		transform: translateY(-1px);
	}

	.btn-pin.pinned:active {
		transform: translateY(0);
		box-shadow: inset 0 1px 2px rgb(0 0 0 / 25%);
	}

	.track-card:hover .btn-pin,
	.track-card.selected .btn-pin {
		opacity: 1;
	}

	.btn-delete {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		width: 20px;
		height: 20px;
		padding: 0;
		margin-left: 2px;
		border: 1px solid transparent;
		border-radius: 3px;
		background: transparent;
		color: var(--ed-text-faint);
		cursor: pointer;
		opacity: 0;
		transition:
			opacity 0.2s,
			background 0.15s,
			border-color 0.15s,
			color 0.15s,
			transform 0.08s;
	}

	.btn-delete svg {
		width: 12px;
		height: 12px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.4;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.track-card:hover .btn-delete {
		opacity: 1;
	}

	.btn-delete:hover {
		background: var(--ed-danger-bg);
		border-color: var(--ed-danger);
		color: var(--ed-danger);
	}

	.btn-delete:active {
		transform: scale(0.92);
	}

	.btn-delete:focus-visible {
		outline: 2px solid var(--ed-danger);
		outline-offset: 1px;
	}
</style>
