export const THEMES = ['rock-light', 'rock-dark', 'rock-on'] as const;

export type ThemeId = (typeof THEMES)[number];

export interface ThemeOption {
	id: ThemeId;
	label: string;
	description: string;
}

export const THEME_OPTIONS: ThemeOption[] = [
	{ id: 'rock-light', label: 'Rock Light', description: 'Dark stage, bright editors' },
	{ id: 'rock-dark', label: 'Rock Dark', description: 'Dark stage, dark editors' },
	{ id: 'rock-on', label: 'Rock On', description: 'Magenta stage lights, violet editors' }
];

export const DEFAULT_THEME: ThemeId = 'rock-dark';

function isThemeId(value: string | null): value is ThemeId {
	return value !== null && (THEMES as readonly string[]).includes(value);
}

/* Theme is a per-app preference: the jam and the mixing room can differ. */
export class ThemeStore {
	current = $state<ThemeId>(DEFAULT_THEME);

	private readonly storageKey: string;

	constructor(appKey: string) {
		this.storageKey = `syncup.theme.${appKey}`;
		this.current = this.readSaved();
		this.apply(this.current);
	}

	set(theme: ThemeId) {
		this.current = theme;
		this.apply(theme);

		try {
			window.localStorage?.setItem(this.storageKey, theme);
		} catch {
			// Private mode or a full quota: the session still works unpersisted.
		}
	}

	next() {
		const index = THEMES.indexOf(this.current);
		this.set(THEMES[(index + 1) % THEMES.length]);
	}

	private readSaved(): ThemeId {
		try {
			const saved = window.localStorage?.getItem(this.storageKey) ?? null;
			return isThemeId(saved) ? saved : DEFAULT_THEME;
		} catch {
			return DEFAULT_THEME;
		}
	}

	private apply(theme: ThemeId) {
		if (typeof document !== 'undefined') {
			document.documentElement.dataset.theme = theme;
		}
	}
}

const stores = new Map<string, ThemeStore>();

export function getThemeStore(appKey: string): ThemeStore {
	let store = stores.get(appKey);

	if (!store) {
		store = new ThemeStore(appKey);
		stores.set(appKey, store);
	}

	return store;
}
