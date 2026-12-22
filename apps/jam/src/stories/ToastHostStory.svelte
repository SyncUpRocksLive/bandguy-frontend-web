<script lang="ts">
	import { onMount } from 'svelte';
	import ToastHost from '@shared/ui/components/ToastHost.svelte';
	import { toast } from '@shared/ui/stores/Toasts.svelte';

	onMount(() => {
		toast.error(
			'Could not save track "Intro Riff"',
			`Unsupported character '<' (U+003C) at line 3, column 12. Only letters, numbers, spaces and LRC punctuation ([ ] { } , : . ! ? @ # ( ) - + & ' ~ " *) are allowed.`
		);
		toast.warning('Unsaved changes', 'Revert or save this track before switching away.');
	});
</script>

<div class="stage">
	<p>Toasts appear bottom-right. This harness fires one error and one warning on mount.</p>
</div>

<ToastHost />

<style>
	.stage {
		min-height: 60vh;
		padding: 2rem;
		background: #1c1917;
		color: #d6d3d1;
		font-family: system-ui, sans-serif;
	}
</style>
