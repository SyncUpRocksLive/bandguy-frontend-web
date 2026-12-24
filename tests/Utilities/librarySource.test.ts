import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Track } from '@shared/services/syncuprocks/musician/Types';
import { TrackType } from '@shared/services/syncuprocks/musician/Types';
import { jamLibrarySource, ownerLibrarySource } from '../../apps/jam/src/Support/Services/LibrarySource';

const track = (overrides: Partial<Track> = {}): Track => ({
	id: 7,
	songId: 3,
	fileSetId: 42,
	name: 'Lead sheet',
	type: TrackType.Global,
	format: 'LYRIC',
	createdAtMsUtc: 0,
	versionNumber: 1,
	...overrides
});

type FetchCall = [string, RequestInit];

function stubFetch(body: unknown = null) {
	const fetchMock = vi.fn(async () => ({
		status: 200,
		ok: true,
		headers: { get: () => 'application/json' },
		blob: async () => new Blob(['[00:01.00]synthetic']),
		json: async () => body
	}));
	vi.stubGlobal('fetch', fetchMock);
	return fetchMock;
}

function calls(fetchMock: ReturnType<typeof stubFetch>): FetchCall[] {
	return fetchMock.mock.calls as unknown as FetchCall[];
}

function ticketOf(call: FetchCall): string | undefined {
	return (call[1].headers as Record<string, string>)['X-Jam-Ticket'];
}

const setsBody = { success: true, data: [{ id: 5, name: 'Set A', songs: [] }], errorMessage: null };

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('library source - track bytes', () => {
	it('reads the local library without a jam ticket', async () => {
		const fetchMock = stubFetch();

		const result = await ownerLibrarySource.loadTrack(track());

		expect(result.ok).toBe(true);
		const [url, init] = calls(fetchMock)[0];
		expect(url).toBe('/api/musician/file/42/data?fileVersion=1');
		expect((init.headers as Record<string, string>)['X-Jam-Ticket']).toBeUndefined();
	});

	it('reads the host library through the shared route with the current ticket', async () => {
		const fetchMock = stubFetch();
		const source = jamLibrarySource('host-1', () => 'ticket-123');

		const result = await source.loadTrack(track());

		expect(result.ok).toBe(true);
		const [url, init] = calls(fetchMock)[0];
		expect(url).toBe('/api/musician/shared/host-1/file/42/data?fileVersion=1');
		expect((init.headers as Record<string, string>)['X-Jam-Ticket']).toBe('ticket-123');
	});

	it('re-reads the ticket for every load so a rotated ticket is used', async () => {
		const fetchMock = stubFetch();
		let ticket = 'first';
		const source = jamLibrarySource('host-1', () => ticket);

		await source.loadTrack(track());
		ticket = 'second';
		await source.loadTrack(track());

		expect(calls(fetchMock).map(ticketOf)).toEqual(['first', 'second']);
	});

	it('fails without a request when the track has no stored file', async () => {
		const fetchMock = stubFetch();

		const result = await ownerLibrarySource.loadTrack(track({ fileSetId: undefined }));

		expect(result.ok).toBe(false);
		expect(fetchMock).not.toHaveBeenCalled();
	});
});

describe('library source - setlists', () => {
	it('reads the local set overview for standalone use', async () => {
		const fetchMock = stubFetch(setsBody);

		const result = await ownerLibrarySource.getSetsOverview();

		expect(result).toEqual({ ok: true, value: setsBody.data });
		const [url] = calls(fetchMock)[0];
		expect(url).toBe('/api/musician/sets/overview');
		expect(ticketOf(calls(fetchMock)[0])).toBeUndefined();
	});

	it('reads the host set overview so a co-leader sees the host available sets', async () => {
		const fetchMock = stubFetch(setsBody);
		const source = jamLibrarySource('host-1', () => 'ticket-123');

		const result = await source.getSetsOverview();

		expect(result.ok).toBe(true);
		const [url] = calls(fetchMock)[0];
		expect(url).toBe('/api/musician/shared/host-1/sets/overview');
		expect(ticketOf(calls(fetchMock)[0])).toBe('ticket-123');
	});

	it('reads a complete set from the host library', async () => {
		const fetchMock = stubFetch({ success: true, data: { id: 5, name: 'Set A', songs: [] }, errorMessage: null });
		const source = jamLibrarySource('host-1', () => 'ticket-123');

		const result = await source.getSetComplete(5);

		expect(result.ok).toBe(true);
		const [url] = calls(fetchMock)[0];
		expect(url).toBe('/api/musician/shared/host-1/sets/complete/5?useCache=false');
		expect(ticketOf(calls(fetchMock)[0])).toBe('ticket-123');
	});

	it('surfaces the API error message', async () => {
		stubFetch({ success: false, data: null, errorMessage: 'forbidden' });

		const result = await jamLibrarySource('host-1', () => 'ticket-123').getSetsOverview();

		expect(result.ok).toBe(false);
		expect(result.ok === false && result.error.message).toContain('forbidden');
	});

	it('fails without a request when the jam ticket is missing', async () => {
		const fetchMock = stubFetch(setsBody);

		const result = await jamLibrarySource('host-1', () => undefined).getSetsOverview();

		expect(result.ok).toBe(false);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('identifies each library so queries refetch when the active library changes', () => {
		expect(ownerLibrarySource.key).toBe('owner');
		expect(jamLibrarySource('host-1', () => 'x').key).toBe('jam:host-1');
	});
});
