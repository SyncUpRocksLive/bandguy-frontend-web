import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = resolve(__dirname, '../..');
const tokensPath = join(repoRoot, 'packages/shared/src/ui/theme/tokens.css');

type Declarations = Record<string, string>;

function parseDeclarations(body: string): Declarations {
	const declarations: Declarations = {};

	for (const line of body.split(';')) {
		const separator = line.indexOf(':');
		if (separator < 0) continue;

		const name = line.slice(0, separator).trim();
		const value = line.slice(separator + 1).trim();
		if (name.startsWith('--')) declarations[name] = value;
	}

	return declarations;
}

function loadTokens() {
	const css = readFileSync(tokensPath, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
	const base: Declarations = {};
	const themes: Record<string, Declarations> = {};

	for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
		const selector = match[1];
		const declarations = parseDeclarations(match[2]);
		const themeMatch = selector.match(/data-theme='([a-z-]+)'/);

		if (!themeMatch) {
			Object.assign(base, declarations);
			continue;
		}

		themes[themeMatch[1]] = declarations;
		if (selector.split(',').some((part) => part.trim() === ':root')) {
			Object.assign(base, declarations);
		}
	}

	return { base, themes };
}

function sourceFiles(directory: string): string[] {
	return readdirSync(directory).flatMap((entry) => {
		const path = join(directory, entry);
		if (entry === 'node_modules' || entry === 'public' || entry === 'dist' || entry === 'storybook-static') return [];
		if (statSync(path).isDirectory()) return sourceFiles(path);
		return /\.(svelte|css)$/.test(entry) ? [path] : [];
	});
}

describe('theme tokens', () => {
	const { base, themes } = loadTokens();
	const themeNames = ['rock-light', 'rock-dark', 'rock-on'];

	it('defines every theme', () => {
		for (const theme of themeNames) {
			expect(themes[theme], theme).toBeDefined();
		}
	});

	it('resolves the same token set for every theme', () => {
		const expected = Object.keys({ ...base, ...themes['rock-dark'] }).sort();

		for (const theme of themeNames) {
			const resolved = Object.keys({ ...base, ...themes[theme] }).sort();
			expect(resolved, theme).toEqual(expected);
		}
	});

	it('keeps editor surfaces distinct between light and dark', () => {
		const light = { ...base, ...themes['rock-light'] };
		const dark = { ...base, ...themes['rock-dark'] };

		expect(light['--ed-bg']).not.toBe(dark['--ed-bg']);
		expect(light['--ed-text']).not.toBe(dark['--ed-text']);
	});

	it('has no component reference to an undefined theme token', () => {
		const defined = new Set(Object.keys({ ...base, ...themes['rock-dark'] }));
		const referenced = new Set<string>();

		for (const path of ['apps', 'packages'].flatMap((dir) => sourceFiles(join(repoRoot, dir)))) {
			const source = readFileSync(path, 'utf8');
			for (const match of source.matchAll(/var\((--(?:sg|ed)-[a-z0-9-]+)/g)) {
				referenced.add(match[1]);
			}
		}

		const missing = [...referenced].filter((name) => !defined.has(name)).sort();
		expect(missing).toEqual([]);
	});
});
