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
	<path d="M7.4 2.6h8.8a2.2 2.2 0 0 1 2.2 2.2v9.4" />
	<path d="M7.4 2.6A2.2 2.2 0 0 0 5.2 4.8v14.4a2.2 2.2 0 0 0 2.2 2.2h4.2" />
	<path d="M8 7h6M8 10.6h6M8 14.2h3.6" />
	<path d="M20.6 10.4l2 2-8.2 8.2-3 0.9 0.9-3z" />
</svg>
