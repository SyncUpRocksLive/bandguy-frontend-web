import path from 'path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

/**
 * Vitest runs from the monorepo root (the landing page `vite.config.ts` sets
 * `root: 'public'`, which hides `tests/`). Keep this config separate so
 * `npm test` can find the shared parser tests without changing the dev server.
 *
 * The Svelte plugin is only here so component tests can render a component with
 * `svelte/server` (no browser needed).
 */
export default defineConfig({
	plugins: [svelte({ hot: false })],
	resolve: {
		alias: {
			'@shared': path.resolve(__dirname, './packages/shared/src'),
			// The mixing room owns the song importers, so root tests reach into that app.
			'@mixingroom': path.resolve(__dirname, './apps/mixingroom/src')
		},
		conditions: ['svelte']
	},
	test: {
		root: __dirname,
		include: ['tests/**/*.{test,spec}.ts'],
		environment: 'node'
	}
});
