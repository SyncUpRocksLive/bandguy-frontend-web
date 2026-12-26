<script lang="ts">
	import AuthGate from '@shared/ui/components/AuthGate.svelte';
</script>

<AuthGate>
	{#snippet authenticated()}<p>APP CONTENT</p>{/snippet}
	{#snippet anonymous()}<p>LOGIN CARD</p>{/snippet}
</AuthGate>
