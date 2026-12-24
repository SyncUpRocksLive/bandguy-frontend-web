<script lang="ts">
	import { router } from '@/Router.svelte';
</script>

<div class="home-container">
	<div class="hero-panel">
		<div class="hero-copy">
			<p class="eyebrow">Ready to jam?</p>
			<h1>Choose your jam mode</h1>
			<p class="hero-subtitle">
				Pick the right session for your vibe — solo practice, hosting friends, or joining a live room.
			</p>
		</div>

		<div class="button-grid">
			<button class="home-button primary" onclick={() => router.navigate('SoloSets')}>
				Jam Solo
			</button>

			<button class="home-button success" onclick={() => router.navigate('HostSets')}>
				Start a Jam!
			</button>

			<button class="home-button warning" onclick={() => router.navigate('Guest')}>
				Join a Jam!
			</button>
		</div>
	</div>
</div>

<style>
	:global(body) {
		margin: 0;
		font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
		background: radial-gradient(circle at top left, var(--sg-border), transparent 30%),
			linear-gradient(180deg, var(--sg-bg) 0%, var(--sg-bg-deep) 100%);
		color: var(--sg-text-strong);
	}

	.home-container {
		min-height: 100vh;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 2rem 1.25rem;
	}

	.hero-panel {
		width: min(100%, 980px);
		padding: clamp(2rem, 3vw, 3rem);
		border-radius: 2rem;
		background: var(--sg-surface-solid);
		box-shadow: 0 30px 80px var(--sg-shadow);
		border: 1px solid var(--sg-border-subtle);
		backdrop-filter: blur(14px);
	}

	.hero-copy {
		max-width: 680px;
		margin: 0 auto 2rem;
		text-align: center;
	}

	.eyebrow {
		margin: 0 0 0.75rem;
		font-size: 0.9rem;
		letter-spacing: 0.18em;
		text-transform: uppercase;
		font-weight: 700;
		color: var(--sg-accent-2);
	}

	h1 {
		margin: 0;
		font-size: clamp(2.1rem, 3.4vw, 3.6rem);
		line-height: 1.03;
		letter-spacing: -0.04em;
	}

	.hero-subtitle {
		margin: 1rem auto 0;
		max-width: 620px;
		font-size: 1rem;
		line-height: 1.8;
		color: var(--sg-text-muted);
	}

	.button-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 1rem;
	}

	.home-button {
		width: 100%;
		padding: 1.15rem 1.4rem;
		font-size: 1rem;
		font-weight: 700;
		border: none;
		border-radius: 1rem;
		cursor: pointer;
		transition: transform 0.25s ease, box-shadow 0.25s ease, filter 0.25s ease;
		color: white;
		text-transform: uppercase;
		letter-spacing: 0.02em;
		box-shadow: 0 12px 30px var(--sg-shadow);
	}

	.home-button:hover {
		transform: translateY(-2px);
		filter: brightness(1.05);
		box-shadow: 0 18px 40px var(--sg-shadow);
	}

	.home-button:active {
		transform: translateY(0);
	}

	.primary {
		background: linear-gradient(135deg, var(--sg-accent), var(--sg-accent-hover));
	}

	.success {
		background: linear-gradient(135deg, var(--sg-success), var(--sg-success-hover));
	}

	.warning {
		background: linear-gradient(135deg, var(--sg-warning), var(--sg-accent-2));
		color: var(--sg-text-strong);
	}

	@media (max-width: 840px) {
		.hero-panel {
			padding: 2rem;
		}

		.button-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 620px) {
		.home-container {
			padding: 1.5rem 1rem;
		}

		.hero-copy {
			margin-bottom: 1.5rem;
		}

		.button-grid {
			grid-template-columns: 1fr;
		}

		.home-button {
			padding: 1rem 1.1rem;
		}
	}
</style>

