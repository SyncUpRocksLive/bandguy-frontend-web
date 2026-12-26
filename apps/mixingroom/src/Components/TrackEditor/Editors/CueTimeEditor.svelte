<script lang="ts">
	import {
		formatPosition,
		splitTimeMs,
		stepTimeField,
		withFieldValue,
		type CueTimeField
	} from '@shared/display/CueTime';

	interface Props {
		timeMs: number;
		maxMs: number;
		label: string;
		onchange: (timeMs: number) => void;
	}

	let { timeMs, maxMs, label, onchange }: Props = $props();

	const fields: { key: CueTimeField; caption: string; separator: string }[] = [
		{ key: 'minutes', caption: 'minutes', separator: ':' },
		{ key: 'seconds', caption: 'seconds', separator: '.' },
		{ key: 'milliseconds', caption: 'milliseconds', separator: '' }
	];

	const MAX_TYPED_DIGITS = 9999;

	let parts = $derived(splitTimeMs(timeMs));

	function commit(next: number) {
		if (next !== timeMs) onchange(next);
	}

	function handleChange(event: Event & { currentTarget: HTMLInputElement }, key: CueTimeField) {
		const input = event.currentTarget;
		const typed = input.valueAsNumber;
		if (!Number.isFinite(typed)) {
			input.value = String(parts[key]);
			return;
		}

		const next = withFieldValue(timeMs, key, Math.min(MAX_TYPED_DIGITS, typed), maxMs);
		input.value = String(splitTimeMs(next)[key]);
		commit(next);
	}

	function handleKeydown(event: KeyboardEvent & { currentTarget: HTMLInputElement }, key: CueTimeField) {
		const input = event.currentTarget;

		if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
			event.preventDefault();
			const steps = (event.key === 'ArrowUp' ? 1 : -1) * (event.shiftKey ? 10 : 1);
			const typed = input.valueAsNumber;
			const base = Number.isFinite(typed) ? withFieldValue(timeMs, key, typed, maxMs) : timeMs;
			const next = stepTimeField(base, key, steps, maxMs);
			input.value = String(splitTimeMs(next)[key]);
			commit(next);
			return;
		}

		if (event.key === 'Escape') {
			event.preventDefault();
			input.value = String(parts[key]);
			input.blur();
			return;
		}

		if (event.key === 'Enter') {
			event.preventDefault();
			input.blur();
		}
	}
</script>

<div class="cue-time" role="group" aria-label={`${label} time`}>
	<div class="fields">
		{#each fields as field (field.key)}
			<input
				class="time-part"
				type="number"
				inputmode="numeric"
				min="0"
				step="1"
				value={parts[field.key]}
				aria-label={`${label} ${field.caption}`}
				title={field.caption}
				onchange={(event) => handleChange(event, field.key)}
				onkeydown={(event) => handleKeydown(event, field.key)}
				onfocus={(event) => event.currentTarget.select()}
			/>
			{#if field.separator}
				<span class="separator" aria-hidden="true">{field.separator}</span>
			{/if}
		{/each}
	</div>
	<span class="summary">{formatPosition(timeMs)}</span>
</div>

<style>
	.cue-time {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.fields {
		display: flex;
		align-items: center;
		gap: 1px;
	}

	.time-part {
		width: 4.2em;
		min-width: 0;
		padding: 4px 2px;
		border: 1px solid var(--ed-border);
		border-radius: 3px;
		background: var(--ed-bg);
		color: var(--ed-text);
		font: inherit;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
		text-align: center;
	}

	.time-part:focus-visible {
		outline: 2px solid var(--ed-accent);
		outline-offset: 0;
	}

	.separator {
		color: var(--ed-text-muted);
		font-variant-numeric: tabular-nums;
		line-height: 1;
	}

	.summary {
		color: var(--ed-text-muted);
		font-size: 11px;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}

	@media (max-width: 520px) {
		.summary {
			display: none;
		}
	}
</style>
