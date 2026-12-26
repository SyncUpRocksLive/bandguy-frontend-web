<script lang="ts">
	let { size = 24, color = "red" } = $props();
</script>

<svg
	xmlns="http://www.w3.org/2000/svg"
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke={color}
	stroke-width="1.6"
	stroke-linecap="round"
	stroke-linejoin="round"
>
	<circle cx="12" cy="12" r="9.2" />
	<circle cx="12" cy="12" r="3.2" />
	<circle cx="12" cy="12" r="0.5" fill={color} />
	<path d="M12 5.6a6.4 6.4 0 0 1 6.4 6.4M12 8.2a3.8 3.8 0 0 1 3.8 3.8" />
</svg>
