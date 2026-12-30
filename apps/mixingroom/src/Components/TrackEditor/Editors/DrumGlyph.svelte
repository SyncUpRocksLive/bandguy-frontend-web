<script lang="ts">
	interface Props {
		cymbal: boolean;
		open?: boolean;
		half?: boolean;
	}

	let { cymbal, open = false, half = false }: Props = $props();
</script>

<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true">
	{#if cymbal}
		{#if open}
			<path d="M3 9.5 C3 3 21 3 21 9.5" />
			<path d="M3 14.5 C3 21 21 21 21 14.5" />
		{:else if half}
			<ellipse cx="12" cy="12" rx="9.5" ry="6" />
		{:else}
			<line x1="2" y1="2" x2="22" y2="22" />
			<line x1="22" y1="2" x2="2" y2="22" />
		{/if}
	{:else}
		<circle class="dot" cx="12" cy="12" r="10" />
	{/if}
</svg>

<style>
	.glyph {
		display: block;
		width: var(--glyph-size, 24px);
		height: var(--glyph-size, 24px);
		overflow: visible;
	}

	line,
	circle,
	ellipse,
	path {
		stroke: currentColor;
		stroke-width: 2.5;
		stroke-linecap: butt;
		fill: none;
		shape-rendering: geometricPrecision;
	}

	.dot {
		fill: currentColor;
		stroke: none;
	}
</style>
