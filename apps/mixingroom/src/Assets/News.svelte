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
		d="M4.6 9.6h2.8l8.2-4.4v13.6l-8.2-4.4H4.6A1.6 1.6 0 0 1 3 12.8v-1.6a1.6 1.6 0 0 1 1.6-1.6z"
	/>
	<path d="M7.4 14.4l1 5.1a1.5 1.5 0 0 0 1.5 1.2h0.9" />
	<path d="M18.6 9.4a4 4 0 0 1 0 5.2M21.2 7.4a7.4 7.4 0 0 1 0 9.2" />
</svg>
