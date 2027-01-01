<script lang="ts">
	import {
		DEFAULT_COUNT_IN_BEATS,
		DEFAULT_COUNT_IN_BPM,
		type SetlistTransition
	} from "@shared/setlist/SetlistConfiguration";

	interface Props {
		gap: SetlistTransition;
		/** False for the gap before the first song: the set cannot start with a break. */
		allowBreak: boolean;
		label?: string;
		onchange: (patch: Partial<SetlistTransition>) => void;
	}

	let { gap, allowBreak, label = 'then', onchange }: Props = $props();

	function setStart(countedIn: boolean) {
		onchange(countedIn
			? { start: 'count-in', beats: gap.beats ?? DEFAULT_COUNT_IN_BEATS, bpm: gap.bpm ?? DEFAULT_COUNT_IN_BPM }
			: { start: 'immediate' });
	}
</script>

<li class="gap-row">
	<span class="gap-label">{label}</span>

	{#if allowBreak}
		<label class="gap-break">
			<input
				type="checkbox"
				checked={gap.break}
				onchange={(event) => onchange({ break: event.currentTarget.checked })}
			/>
			<span>pause for a break</span>
		</label>
	{/if}

	<span class="gap-unit">{allowBreak ? 'and' : 'starts'}</span>

	<label class="gap-start">
		<input type="checkbox" checked={gap.start === 'count-in'} onchange={(event) => setStart(event.currentTarget.checked)} />
		<span>count-in</span>
	</label>

	{#if gap.start === 'count-in'}
		<input
			class="gap-number"
			type="number"
			min="1"
			max="16"
			value={gap.beats ?? DEFAULT_COUNT_IN_BEATS}
			oninput={(event) => onchange({ beats: Number(event.currentTarget.value) })}
			aria-label="Beats of count-in"
		/>
		<span class="gap-unit">beats at</span>
		<input
			class="gap-number"
			type="number"
			min="30"
			max="300"
			step="5"
			value={gap.bpm ?? DEFAULT_COUNT_IN_BPM}
			oninput={(event) => onchange({ bpm: Number(event.currentTarget.value) })}
			aria-label="Count-in tempo"
		/>
		<span class="gap-unit">bpm</span>
	{/if}

	{#if allowBreak && gap.break}
		<input
			class="gap-text"
			type="text"
			maxlength="40"
			placeholder="What happens during the break (optional)"
			value={gap.label ?? ''}
			oninput={(event) => onchange({ label: event.currentTarget.value })}
			aria-label="Break description"
		/>
	{/if}
</li>

<style>
	.gap-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		margin: 0.15rem 0 0.15rem 2rem;
		padding: 0.35rem 0.5rem;
		border-left: 2px dashed var(--ed-border);
		color: var(--sg-text-muted);
		font-size: 0.78rem;
	}

	.gap-label {
		font-style: italic;
		opacity: 0.8;
	}

	.gap-break,
	.gap-start {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		cursor: pointer;
	}

	.gap-number,
	.gap-text {
		background: var(--sg-surface-raised);
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		color: var(--sg-text);
		font-size: 0.78rem;
		padding: 0.15rem 0.3rem;
	}

	.gap-number {
		width: 3.6rem;
	}

	.gap-text {
		flex: 1;
		min-width: 8rem;
	}

	.gap-unit {
		opacity: 0.75;
	}
</style>
