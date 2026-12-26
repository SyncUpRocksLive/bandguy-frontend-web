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
	<path
		d="M6.2 2.6h7.6l4.6 4.6v12.2a2.2 2.2 0 0 1-2.2 2.2H6.2A2.2 2.2 0 0 1 4 19.4V4.8a2.2 2.2 0 0 1 2.2-2.2z"
	/>
	<path d="M13.6 2.8v4.4h4.6" />
	<path d="M8.2 11.2l2.4-.5v5.2" />
	<ellipse cx="7.4" cy="16.5" rx="1.8" ry="1.35" transform="rotate(-20 7.4 16.5)" />
	<path d="M12.6 12.2h5M12.6 15.6h5M12.6 18.8h3.2" />
</svg>
