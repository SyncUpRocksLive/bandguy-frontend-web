import { GetAuthState } from '@shared/services/syncuprocks/auth/Api';
import { MIXING_STATION_ROLE, type LoggedInStatus } from '@shared/services/syncuprocks/auth/Types';

class AuthService {
	// Use $state so the UI can react to login changes
	isAuthenticated = $state<boolean | null>(null); // null = "checking", true, or false
	user = $state<LoggedInStatus | null>(null);
	isChecking = $state(false);

	private intervalId: number | null = null;
	private loginUrl: string | null = null;
	private logoutUrl: string | null = null;

	constructor() {
		this.checkStatus();
		this.startPolling();
	}

	async checkStatus() {
		if (this.isChecking) {
			console.warn('Already checking auth status, skipping...');
			return;
		}

		this.isChecking = true;

		try {
			const loginState = await GetAuthState();

			// Update state
			this.isAuthenticated = loginState ? loginState.isLoggedIn : false;
			this.user = loginState;

			if (loginState) {
				this.loginUrl = loginState.logInUrl || null;
				this.logoutUrl = loginState.logOutUrl || null;
			}

			// If we were logged in and now we aren't, stop polling
			if (this.isAuthenticated === false) {
				this.stopPolling();
			}
		} catch (err) {
			this.isAuthenticated = false;
		} finally {
			this.isChecking = false;
		}
	}

	startPolling() {
		if (this.intervalId) return;
		// Check every 5 minutes (300,000 ms)
		this.intervalId = window.setInterval(() => this.checkStatus(), 300_000);
	}

	stopPolling() {
		if (this.intervalId) {
			clearInterval(this.intervalId);
			this.intervalId = null;
		}
	}

	/** Roles granted by the identity provider (never null once known). */
	get roles(): string[] {
		return this.user?.roles ?? [];
	}

	hasRole(role: string): boolean {
		return this.roles.includes(role);
	}

	/** True only once we know the user is authenticated and holds the Mixing Room role. */
	get canAccessMixingStation(): boolean {
		return this.isAuthenticated === true && this.hasRole(MIXING_STATION_ROLE);
	}

	login(returnUrl?: string) {
		// Standard OIDC redirect
		const url = (this.loginUrl || '/api/auth/login') + (returnUrl ? `?returnUrl=${encodeURIComponent(returnUrl)}` : '');
		console.log(`Redirecting to login: ${url}`);
		window.location.href = url;
	}

	logout() {
		// Standard OIDC redirect
		window.location.href = this.logoutUrl || '/api/auth/logout';
	}
}

export const auth = new AuthService();
