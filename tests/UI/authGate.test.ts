import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';

const state = vi.hoisted(() => ({ isAuthenticated: null as boolean | null }));

vi.mock('@shared/ui/stores/Auth.svelte', () => ({
	auth: {
		get isAuthenticated() {
			return state.isAuthenticated;
		}
	}
}));

import AuthGateFixture from './AuthGateFixture.svelte';

describe('AuthGate', () => {
	it('shows a neutral pending state while the session is unknown', () => {
		state.isAuthenticated = null;

		const { body } = render(AuthGateFixture);

		expect(body).toContain('Checking your session');
		expect(body).not.toContain('APP CONTENT');
		expect(body).not.toContain('LOGIN CARD');
	});

	it('renders the authenticated app once the session is known', () => {
		state.isAuthenticated = true;

		const { body } = render(AuthGateFixture);

		expect(body).toContain('APP CONTENT');
		expect(body).not.toContain('LOGIN CARD');
	});

	it('renders the login card only after an anonymous result', () => {
		state.isAuthenticated = false;

		const { body } = render(AuthGateFixture);

		expect(body).toContain('LOGIN CARD');
		expect(body).not.toContain('APP CONTENT');
	});
});
