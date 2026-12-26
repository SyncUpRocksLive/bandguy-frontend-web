import type { StorybookConfig } from '@storybook/svelte-vite';

/**
 * Mixingroom has its own Storybook (port 6007) so fixtures type check against this app's `@/*` aliases.
 * Jam runs its own on 6006 - components are never shared between the two catalogs.
 */
const config: StorybookConfig = {
	stories: ['../src/**/*.stories.@(js|jsx|mjs|ts|tsx)'],
	framework: {
		name: '@storybook/svelte-vite',
		options: {}
	}
};

export default config;
