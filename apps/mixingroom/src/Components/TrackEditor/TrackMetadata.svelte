<!--
@component
Shared metadata block for a track's current file version. One layout for every format so the editors stay
visually consistent.
-->
<script lang="ts">
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import { formatBytes } from '@shared/display/DisplayHelpers';

	interface Props {
		track: Track;
		formatLabel: string;
	}

	const { track, formatLabel }: Props = $props();

	const dateLabel = $derived(track.fileUploadedAtMsUtc ? 'Uploaded' : 'Created');
	const dateValue = $derived(track.fileUploadedAtMsUtc ?? track.createdAtMsUtc);
	const dateText = $derived(dateValue ? new Date(dateValue).toLocaleString() : '—');
</script>

<dl class="track-meta-list">
	<div>
		<dt>Version</dt>
		<dd>{track.versionNumber ?? '—'}</dd>
	</div>
	<div>
		<dt>{dateLabel}</dt>
		<dd>{dateText}</dd>
	</div>
	<div>
		<dt>Format</dt>
		<dd>{formatLabel}</dd>
	</div>
	<div>
		<dt>Size</dt>
		<dd>{formatBytes(track.fileSizeBytes) || '—'}</dd>
	</div>
</dl>

<style>
	.track-meta-list {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
		gap: 0.35rem 1rem;
		margin: 0;
		padding: 0.5rem 0;
		border-top: 1px solid var(--ed-border, #ddd);
		border-bottom: 1px solid var(--ed-border, #ddd);
		font-size: 0.85rem;
	}

	.track-meta-list dt {
		color: var(--text-muted, #888);
		font-size: 0.75rem;
		text-transform: uppercase;
		letter-spacing: 0.03em;
	}

	.track-meta-list dd {
		margin: 0;
	}
</style>
