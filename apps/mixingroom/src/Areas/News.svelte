<script lang="ts">
	import { onMount } from "svelte";
	import NewsIcon from "@/Assets/News.svelte";
	import { auth } from "@shared/ui/stores/Auth.svelte";
	import { getNews } from "@shared/services/syncuprocks/news/Api";
	import {
		NEWS_CATEGORIES,
		newsCategoryMeta,
		type NewsCategory,
		type NewsCategoryMeta,
		type NewsItem
	} from "@shared/services/syncuprocks/news/Types";
	import { markdownExcerpt, renderMarkdown } from "@shared/display/newsMarkdown";

	let items = $state<NewsItem[]>([]);
	let loading = $state(true);
	let error = $state<string | null>(null);
	let activeCategory = $state<NewsCategory | null>(null);
	let openItem = $state<NewsItem | null>(null);

	async function load(userId: string) {
		loading = true;
		error = null;

		const result = await getNews(userId);
		loading = false;

		if (!result.ok) {
			error = 'Could not load news right now.';
			return;
		}

		items = result.value;
	}

	$effect(() => {
		if (auth.user?.userId) {
			load(auth.user.userId);
		} else if ($state.snapshot(auth.isAuthenticated) === false) {
			loading = false;
		}
	});

	onMount(() => {
		const onKeydown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') openItem = null;
		};
		window.addEventListener('keydown', onKeydown);
		return () => window.removeEventListener('keydown', onKeydown);
	});

	const presentCategories = $derived.by(() => {
		const seen = new Set<string>();
		for (const item of items) for (const category of item.categories) seen.add(category);
		return NEWS_CATEGORIES.filter((category) => seen.has(category.slug));
	});

	// Filtering happens here because the server already returns at most ten items.
	const visibleItems = $derived(
		activeCategory
			? items.filter((item) => item.categories.includes(activeCategory!))
			: items
	);

	const tagsFor = (item: NewsItem): NewsCategoryMeta[] =>
		item.categories.map(newsCategoryMeta).filter((meta): meta is NewsCategoryMeta => meta !== undefined);

	const formatDate = (msUtc: number | null) =>
		msUtc ? new Date(msUtc).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '';

	function open(item: NewsItem) {
		openItem = item;
	}

	function closeOnBackdrop(event: MouseEvent) {
		if (event.target === event.currentTarget) openItem = null;
	}
</script>

<section class="news">
	<header class="news-header">
		<NewsIcon size={56} color="currentColor" />
		<div>
			<h2>News!</h2>
			<p>Announcements about new features, changes and fixes.</p>
		</div>
	</header>

	{#if loading}
		<p class="news-notice">Loading news...</p>
	{:else if error}
		<p class="news-notice">{error}</p>
	{:else if items.length === 0}
		<div class="news-empty">
			<NewsIcon size={40} color="currentColor" />
			<h4>No news right now</h4>
			<p>Check back soon - announcements about new features, changes and fixes will show up here.</p>
		</div>
	{:else}
		{#if presentCategories.length > 1}
			<div class="news-filters">
				<button
					class={['chip', activeCategory === null && 'chip-active']}
					onclick={() => (activeCategory = null)}
				>All</button>
				{#each presentCategories as category (category.slug)}
					<button
						class={['chip', activeCategory === category.slug && 'chip-active']}
						style="--chip-color: {category.color}"
						onclick={() => (activeCategory = activeCategory === category.slug ? null : category.slug)}
					>{category.label}</button>
				{/each}
			</div>
		{/if}

		<ul class="news-list">
			{#each visibleItems as item (item.id)}
				<li>
					<button class="news-item" onclick={() => open(item)}>
						<div class="news-item-top">
							{#if item.pinned}
								<span class="pin">Pinned</span>
							{/if}
							{#each tagsFor(item) as tag (tag.slug)}
								<span class="tag" style="--tag-color: {tag.color}">{tag.label}</span>
							{/each}
							<span class="date">{formatDate(item.publishedAtMsUtc)}</span>
						</div>
						<h4>{item.title}</h4>
						<p>{markdownExcerpt(item.descriptionMarkdown)}</p>
					</button>
				</li>
			{/each}
		</ul>

		{#if visibleItems.length === 0}
			<div class="news-empty">
				<p>No news in that category right now - try another one.</p>
			</div>
		{/if}
	{/if}
</section>

{#if openItem}
	<div class="modal-overlay" role="presentation" onclick={closeOnBackdrop}>
		<div class="modal-dialog" role="dialog" aria-modal="true" aria-label={openItem.title} tabindex="-1">
			<button class="modal-close" onclick={() => (openItem = null)} aria-label="Close">×</button>

			<div class="news-item-top">
				{#if openItem.pinned}
					<span class="pin">Pinned</span>
				{/if}
				{#each tagsFor(openItem) as tag (tag.slug)}
					<span class="tag" style="--tag-color: {tag.color}">{tag.label}</span>
				{/each}
				<span class="date">{formatDate(openItem.publishedAtMsUtc)}</span>
			</div>

			<h3>{openItem.title}</h3>

			<div class="modal-body">
				<!-- {@html} is safe here: renderMarkdown escapes all author text and only emits a fixed tag set. -->
				{@html renderMarkdown(openItem.descriptionMarkdown)}
			</div>

			{#if openItem.linkUrl}
				<a class="btn btn-primary" href={openItem.linkUrl} target="_blank" rel="noopener noreferrer">
					{openItem.linkLabel || 'Learn more'}
				</a>
			{/if}
		</div>
	</div>
{/if}

<style>
	/* The stage artwork sits behind the app, so the page needs its own dark panel to stay readable. */
	.news {
		max-width: 760px;
		margin: 2rem auto;
		padding: 2rem;
		border: 1px solid var(--sg-border);
		border-radius: 14px;
		background: var(--sg-surface-sunken);
		backdrop-filter: blur(14px) saturate(120%);
		box-shadow: 0 18px 40px var(--sg-shadow);
	}

	.news-header {
		display: flex;
		align-items: center;
		gap: 1rem;
		margin-bottom: 2rem;
		color: var(--sg-text-strong);
	}

	.news-header h2 {
		margin: 0 0 0.25rem;
		font-size: 1.8rem;
	}

	.news-header p {
		margin: 0;
		color: var(--sg-text-muted);
		font-size: 0.9rem;
	}

	.news-filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-bottom: 1.25rem;
	}

	.chip {
		border: 1px solid var(--sg-border);
		background: var(--sg-surface-raised);
		color: var(--sg-text-muted);
		border-radius: 999px;
		padding: 0.3rem 0.85rem;
		font-size: 0.8rem;
		cursor: pointer;
		transition: background 0.15s, color 0.15s, border-color 0.15s;
	}

	.chip:hover {
		border-color: var(--chip-color, var(--sg-text-muted));
		color: var(--sg-text);
	}

	.chip-active {
		background: var(--chip-color, var(--sg-text-strong));
		border-color: var(--chip-color, var(--sg-text-strong));
		color: #fff;
	}

	.news-list {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.news-item {
		display: block;
		width: 100%;
		text-align: left;
		cursor: pointer;
		border: 1px solid var(--sg-border);
		border-radius: 10px;
		padding: 1rem 1.25rem;
		background: var(--sg-surface-raised);
		color: inherit;
		font: inherit;
		transition: border-color 0.15s, transform 0.15s;
	}

	.news-item:hover,
	.news-item:focus-visible {
		border-color: var(--sg-accent);
		transform: translateY(-1px);
	}

	.news-item-top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		margin-bottom: 0.45rem;
	}

	.pin {
		font-size: 0.7rem;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--sg-text-strong);
		border: 1px solid var(--sg-text-strong);
		border-radius: 4px;
		padding: 0.05rem 0.35rem;
	}

	.tag {
		font-size: 0.7rem;
		font-weight: 600;
		padding: 0.1rem 0.45rem;
		border-radius: 999px;
		color: var(--tag-color);
		background: color-mix(in srgb, var(--tag-color) 18%, transparent);
	}

	.date {
		margin-left: auto;
		font-size: 0.75rem;
		color: var(--sg-text-muted);
	}

	.news-item h4 {
		margin: 0 0 0.35rem;
		color: var(--sg-text);
		font-size: 1rem;
	}

	.news-item p {
		margin: 0;
		color: var(--sg-text-muted);
		font-size: 0.9rem;
		line-height: 1.4;
	}

	.news-notice {
		margin: 1.5rem 0;
		color: var(--sg-text-muted);
		font-size: 0.9rem;
		text-align: center;
	}

	.news-empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.35rem;
		margin-top: 1.5rem;
		padding: 2rem 1rem;
		border: 1px dashed var(--sg-border);
		border-radius: 10px;
		color: var(--sg-text-muted);
		text-align: center;
	}

	.news-empty h4 {
		margin: 0.35rem 0 0;
		color: var(--sg-text);
		font-size: 1rem;
	}

	.news-empty p {
		margin: 0;
		max-width: 26rem;
		font-size: 0.9rem;
		line-height: 1.45;
	}

	.modal-overlay {
		position: fixed;
		inset: 0;
		background-color: var(--ed-overlay, rgba(0, 0, 0, 0.55));
		backdrop-filter: blur(4px);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1000;
		padding: 1rem;
	}

	.modal-dialog {
		position: relative;
		background: var(--sg-surface-solid);
		color: var(--sg-text);
		border: 1px solid var(--sg-border);
		border-radius: 10px;
		padding: 1.5rem 1.75rem;
		box-shadow: 0 12px 40px rgba(0, 0, 0, 0.45);
		max-width: 640px;
		width: 100%;
		max-height: 85vh;
		overflow-y: auto;
	}

	.modal-dialog h3 {
		margin: 0 0 1rem;
		font-size: 1.35rem;
	}

	.modal-close {
		position: absolute;
		top: 0.5rem;
		right: 0.75rem;
		background: none;
		border: none;
		color: var(--sg-text-muted);
		font-size: 1.5rem;
		line-height: 1;
		cursor: pointer;
	}

	.modal-close:hover {
		color: var(--sg-text);
	}

	.modal-body {
		font-size: 0.92rem;
		line-height: 1.6;
		color: var(--sg-text);
	}

	.modal-body :global(h2),
	.modal-body :global(h3),
	.modal-body :global(h4) {
		margin: 1.25rem 0 0.5rem;
		font-size: 1rem;
	}

	.modal-body :global(p) {
		margin: 0 0 0.85rem;
	}

	.modal-body :global(ul),
	.modal-body :global(ol) {
		margin: 0 0 0.85rem;
		padding-left: 1.25rem;
	}

	.modal-body :global(img) {
		max-width: 100%;
		border-radius: 8px;
		margin: 0.5rem 0;
	}

	.modal-body :global(a) {
		color: var(--sg-accent, #7c5cff);
	}

	.modal-body :global(code) {
		background: color-mix(in srgb, var(--sg-text-muted) 20%, transparent);
		border-radius: 4px;
		padding: 0.1rem 0.3rem;
		font-size: 0.85em;
	}
</style>
