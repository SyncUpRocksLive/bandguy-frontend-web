export type NewsCategory = 'syncup' | 'music' | 'tech' | 'gig' | 'concert' | 'release' | 'maintenance';

export interface NewsItem {
	id: number;
	slug: string;
	title: string;
	descriptionMarkdown: string;
	publishedAtMsUtc: number | null;
	showAfterMsUtc: number | null;
	stopShowingAtMsUtc: number | null;
	categories: string[];
	pinned: boolean;
	icon: string | null;
	linkUrl: string | null;
	linkLabel: string | null;
}

export interface NewsCategoryMeta {
	slug: NewsCategory;
	label: string;
	color: string;
}

/** Display order and colours for the category chips; the server restricts slugs to this set. */
export const NEWS_CATEGORIES: NewsCategoryMeta[] = [
	{ slug: 'syncup', label: 'SyncUp', color: '#7c5cff' },
	{ slug: 'music', label: 'Music', color: '#3ba55d' },
	{ slug: 'tech', label: 'Tech', color: '#3ca4f5' },
	{ slug: 'gig', label: 'Gig', color: '#f2a33c' },
	{ slug: 'concert', label: 'Concert', color: '#e2559b' },
	{ slug: 'release', label: 'Release', color: '#00b8a9' },
	{ slug: 'maintenance', label: 'Maintenance', color: '#9aa4b2' }
];

export const newsCategoryMeta = (slug: string): NewsCategoryMeta | undefined =>
	NEWS_CATEGORIES.find((category) => category.slug === slug);
