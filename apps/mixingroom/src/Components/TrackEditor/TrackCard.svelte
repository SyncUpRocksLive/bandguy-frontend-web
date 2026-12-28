<script lang="ts">
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import { isAudioTrack } from '@shared/parsers/tracks/AudioTrack';
	import { MARKER_CUE_TRACK_FORMAT } from '@shared/parsers/tracks/MarkerCueTrack';

	interface Props {
		track: Track;
		isSelected?: boolean;
		isPinned?: boolean;
		monitorable?: boolean;
		onselect?: () => void;
		ontogglepin?: () => void;
		ondelete?: () => void;
	}

	const {
		track,
		isSelected = false,
		isPinned = false,
		monitorable = true,
		onselect,
		ontogglepin,
		ondelete
	}: Props = $props();

	function trackIcon(track: Track): string {
		if (isAudioTrack(track)) return '🔊';
		if (track.format?.toLowerCase() === MARKER_CUE_TRACK_FORMAT.toLowerCase()) return '🎼';
		if (track.format?.toLowerCase() === 'text') return '📄';

		return '📝';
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
</script>

<div class="track-card" class:selected={isSelected} onclick={onselect}>
	<div class="track-content">
		<div class="track-icon">{trackIcon(track)}</div>
		<div class="track-info">
			<div class="track-name">{track.name}</div>
			<div class="track-meta">
				<span class="track-type">{track.type}</span>
				<span class={formatBadgeClass(track.format)}>{track.format}</span>
			</div>
		</div>
	</div>
	{#if monitorable}
		<button
			class="btn-pin"
			class:pinned={isPinned}
			title={isPinned ? 'Mute in monitor' : 'Unmute in monitor'}
			aria-label={isPinned ? `Mute ${track.name} in monitor` : `Unmute ${track.name} in monitor`}
			aria-pressed={isPinned}
			onclick={handleTogglePin}
		>
			🎧
		</button>
	{/if}
	<button
		class="btn-delete"
		title="Delete track"
		onclick={handleDelete}
		aria-label="Delete {track.name}"
	>
		🗑️
	</button>
</div>

<style>
	.track-card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 12px 16px;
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
		gap: 12px;
		flex: 1;
		min-width: 0;
	}

	.track-icon {
		font-size: 20px;
		flex-shrink: 0;
	}

	.track-info {
		flex: 1;
		min-width: 0;
	}

	.track-name {
		font-size: 14px;
		font-weight: 500;
		color: var(--ed-text);
		margin: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.track-meta {
		display: flex;
		gap: 8px;
		align-items: center;
		font-size: 12px;
		margin-top: 4px;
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
		flex-shrink: 0;
		width: 28px;
		height: 28px;
		padding: 0;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border: 1px solid var(--ed-border);
		border-radius: 6px;
		background: var(--ed-bg-sunken);
		color: var(--ed-text-muted);
		cursor: pointer;
		font-size: 13px;
		opacity: 0.6;
		filter: grayscale(1);
		transition:
			opacity 0.15s,
			filter 0.15s,
			background 0.15s,
			border-color 0.15s,
			box-shadow 0.15s,
			transform 0.15s;
	}

	.btn-pin:hover {
		opacity: 1;
		filter: none;
		border-color: var(--ed-text-muted);
	}

	.btn-pin.pinned {
		opacity: 1;
		filter: none;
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
		flex-shrink: 0;
		background: none;
		border: none;
		font-size: 16px;
		cursor: pointer;
		padding: 4px 8px;
		display: flex;
		align-items: center;
		justify-content: center;
		opacity: 0;
		transition: opacity 0.2s;
	}

	.track-card:hover .btn-delete {
		opacity: 1;
	}

	.btn-delete:hover {
		transform: scale(1.2);
	}
</style>
