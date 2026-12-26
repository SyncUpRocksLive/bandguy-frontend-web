export interface ServerInfoResponse {
	apiVersion: string;
	features: Record<string, boolean>;
}

let cached: ServerInfoResponse | null = null;
let failed = false;
let inFlight: Promise<ServerInfoResponse | null> | null = null;

/** Web build version injected by Vite at build time (see builds/frontend/Dockerfile). */
export function webVersion(): string {
	return import.meta.env.VITE_APP_VERSION || 'dev';
}

export function cachedServerInfo(): ServerInfoResponse | null {
	return cached;
}

export function serverInfoFailed(): boolean {
	return failed;
}

/** Fetches /api/server_info at most once per page load; failures resolve to null and are not retried. */
export function loadServerInfo(): Promise<ServerInfoResponse | null> {
	inFlight ??= fetchServerInfo().then((result) => {
		cached = result;
		failed = result === null;
		return result;
	});
	return inFlight;
}

async function fetchServerInfo(): Promise<ServerInfoResponse | null> {
	try {
		const response = await fetch('/api/server_info', { headers: { Accept: 'application/json' } });
		if (!response.ok) return null;

		const data = await response.json();
		if (!data || typeof data.apiVersion !== 'string' || data.apiVersion.length === 0) return null;

		const features: Record<string, boolean> =
			data.features && typeof data.features === 'object' ? data.features : {};

		return { apiVersion: data.apiVersion, features };
	} catch {
		return null;
	}
}

/** Client-side hints only; the API enforces entitlements. Unknown flag names are false. */
export function hasFeature(name: string): boolean {
	return cached?.features?.[name] === true;
}

export function resetServerInfoCache(): void {
	cached = null;
	failed = false;
	inFlight = null;
}
