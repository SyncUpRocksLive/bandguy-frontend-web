<script lang="ts">
	import type { Track } from '@shared/services/syncuprocks/musician/Types';
	import {
		formatTrackTags,
		MAX_TRACK_TAGS,
		parseTrackTagsInput,
		readTrackTags,
		sameTrackTags
	} from '@shared/parsers/tracks/TrackTags';

	interface Props {
		track: Track;
		disabled?: boolean;
		onchange?: (tags: string[]) => void;
	}

	let { track, disabled = false, onchange }: Props = $props();

	let draft = $state('');
	let invalid = $state<string[]>([]);
	let overflow = $state(0);
	let lastTrackId: number | null = null;
	let lastConfiguration: string | undefined;

	// Only follow external changes (track selection, revert, save). Our own commits update
	// lastConfiguration so typing is not reformatted under the cursor.
	$effect(() => {
		const trackId = track.id;
		const configuration = track.configuration;
		if (trackId === lastTrackId && configuration === lastConfiguration) return;

		lastTrackId = trackId;
		lastConfiguration = configuration;
		draft = formatTrackTags(readTrackTags(configuration));
		invalid = [];
		overflow = 0;
	});

	function handleInput(event: Event & { currentTarget: HTMLInputElement }) {
		draft = event.currentTarget.value;

		const result = parseTrackTagsInput(draft);
		invalid = result.invalid;
		overflow = result.overflow;

		if (sameTrackTags(result.tags, readTrackTags(track.configuration))) return;

		onchange?.(result.tags);
		lastConfiguration = track.configuration;
	}

	function handleBlur() {
		draft = formatTrackTags(readTrackTags(track.configuration));
		invalid = [];
		overflow = 0;
	}

	function handleKeydown(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		if (event.key === 'Enter') {
			event.preventDefault();
			event.currentTarget.blur();
		} else if (event.key === 'Escape') {
			event.preventDefault();
			draft = formatTrackTags(readTrackTags(track.configuration));
			invalid = [];
			overflow = 0;
			event.currentTarget.blur();
		}
	}
</script>

<div class="track-tags">
	<label for="track-tags">Tags</label>
	<button type="button" class="tags-help" aria-label="Tag rules">
		?
		<span class="tags-help-popup" role="tooltip">
			Comma separated, 1–10 letters/numbers, max {MAX_TRACK_TAGS}
		</span>
	</button>
	<div class="tags-input-wrap">
		<input
			id="track-tags"
			type="text"
			value={draft}
			placeholder="Add tags"
			maxlength="120"
			{disabled}
			autocomplete="off"
			spellcheck="false"
			aria-invalid={invalid.length > 0 || overflow > 0}
			aria-describedby={invalid.length > 0 || overflow > 0 ? 'track-tags-error' : undefined}
			oninput={handleInput}
			onblur={handleBlur}
			onkeydown={handleKeydown}
		/>
		{#if invalid.length > 0}
			<span id="track-tags-error" class="tags-error" role="alert">Ignored: {invalid.join(', ')}</span>
		{:else if overflow > 0}
			<span id="track-tags-error" class="tags-error" role="alert">Only the first {MAX_TRACK_TAGS} tags are kept.</span>
		{/if}
	</div>
</div>

<style>
	.track-tags {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 8px;
		padding: 8px 16px;
		border-bottom: 1px solid var(--ed-border);
		background: var(--ed-bg-alt);
		font-size: 12px;
	}

	label {
		color: var(--ed-text-muted);
		font-weight: 600;
	}

	.tags-help {
		position: relative;
		display: inline-flex;
		flex: 0 0 16px;
		align-items: center;
		justify-content: center;
		width: 16px;
		height: 16px;
		padding: 0;
		border: 1px solid var(--ed-border);
		border-radius: 50%;
		background: var(--ed-bg);
		color: var(--ed-text-muted);
		font: inherit;
		font-size: 11px;
		font-weight: 600;
		line-height: 1;
		cursor: help;
	}

	.tags-help:hover,
	.tags-help:focus-visible {
		color: var(--ed-accent);
		border-color: var(--ed-accent);
	}

	.tags-help-popup {
		display: none;
		position: absolute;
		top: calc(100% + 6px);
		left: 0;
		z-index: 20;
		width: max-content;
		max-width: 240px;
		padding: 6px 8px;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		background: var(--ed-bg);
		color: var(--ed-text);
		box-shadow: 0 4px 12px rgb(0 0 0 / 18%);
		font-weight: 400;
		white-space: normal;
	}

	.tags-help:hover .tags-help-popup,
	.tags-help:focus-visible .tags-help-popup {
		display: block;
	}

	.tags-input-wrap {
		position: relative;
		flex: 0 1 320px;
		min-width: 160px;
	}

	input {
		width: 100%;
		padding: 4px 8px;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		background: var(--ed-bg);
		color: var(--ed-text);
		font: inherit;
	}

	input:focus-visible {
		outline: 2px solid var(--ed-accent);
		outline-offset: 1px;
	}

	.tags-error {
		position: absolute;
		top: calc(100% + 4px);
		left: 0;
		z-index: 20;
		width: max-content;
		max-width: 320px;
		padding: 4px 8px;
		border: 1px solid var(--ed-danger);
		border-radius: 4px;
		background: var(--ed-bg);
		color: var(--ed-danger);
		box-shadow: 0 4px 12px rgb(0 0 0 / 18%);
		font-size: 12px;
		white-space: normal;
	}
</style>
