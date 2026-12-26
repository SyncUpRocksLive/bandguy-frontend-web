import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const state = vi.hoisted(() => ({ user: null as { username: string } | null }));

vi.mock('@shared/ui/stores/Auth.svelte', () => ({
	auth: {
		get user() {
			return state.user;
		},
		get isAuthenticated() {
			return state.user ? true : false;
		},
		login: vi.fn(),
		logout: vi.fn()
	}
}));

import AppVersionInfo from '@shared/ui/components/AppVersionInfo.svelte';
import {
	cachedServerInfo,
	hasFeature,
	loadServerInfo,
	resetServerInfoCache,
	serverInfoFailed,
	webVersion
} from '@shared/ui/serverInfo';

function jsonResponse(body: unknown, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
}

beforeEach(() => {
	resetServerInfoCache();
	state.user = null;
});

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('server info loader', () => {
	it('exposes the build-time web version', () => {
		expect(webVersion()).toBe(import.meta.env.VITE_APP_VERSION || 'dev');
	});

	it('loads api version and feature flags once per page load', async () => {
		const fetchMock = vi.fn(async () =>
			jsonResponse({ apiVersion: 'v1.2.3', features: { beta: true, unknown: 'yes' } })
		);
		vi.stubGlobal('fetch', fetchMock);

		const first = await loadServerInfo();
		const second = await loadServerInfo();

		expect(first?.apiVersion).toBe('v1.2.3');
		expect(second).toBe(first);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(hasFeature('beta')).toBe(true);
		expect(hasFeature('unknown')).toBe(false);
		expect(hasFeature('missing')).toBe(false);
		expect(serverInfoFailed()).toBe(false);
	});

	it('resolves failures to null without retrying', async () => {
		const fetchMock = vi.fn(async () => jsonResponse({ error: 'nope' }, 500));
		vi.stubGlobal('fetch', fetchMock);

		await expect(loadServerInfo()).resolves.toBeNull();
		await expect(loadServerInfo()).resolves.toBeNull();

		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(cachedServerInfo()).toBeNull();
		expect(serverInfoFailed()).toBe(true);
	});

	it('treats a malformed payload as unavailable', async () => {
		vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ features: {} })));
		await expect(loadServerInfo()).resolves.toBeNull();
		expect(serverInfoFailed()).toBe(true);
	});
});

describe('AppVersionInfo', () => {
	it('renders nothing for signed-out users', () => {
		const { body } = render(AppVersionInfo);
		expect(body).not.toContain('Web:');
		expect(body).not.toContain('API:');
	});

	it('renders the web and API versions for signed-in users', async () => {
		vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ apiVersion: 'v1.2.3', features: {} })));
		await loadServerInfo();
		state.user = { username: 'tester' };

		const { body } = render(AppVersionInfo);
		expect(body).toContain('Web:');
		expect(body).toContain('v1.2.3');
	});

	it('shows a quiet unavailable state when the API fails', async () => {
		vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({}, 500)));
		await loadServerInfo();
		state.user = { username: 'tester' };

		const { body } = render(AppVersionInfo);
		expect(body).toContain('API version unavailable');
		expect(body).not.toContain('Loading');
	});
});
