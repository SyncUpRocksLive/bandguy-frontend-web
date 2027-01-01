import type { ApiResponseBase } from '@shared/services/syncuprocks/Types';
import type { NewsItem } from '@shared/services/syncuprocks/news/Types';
import { LogError } from '@shared/services/Logger';

export type Result<T, E = Error> =
	| { ok: true; value: T }
	| { ok: false; error: E };

/**
 * News for the signed-in account. The server decides what is visible (account age, publish window, top ten by
 * newest) and answers with an empty list when there is nothing - an empty result is not an error.
 */
export const getNews = async (userId: string, options: { category?: string; signal?: AbortSignal } = {}): Promise<Result<NewsItem[]>> => {
	const params = new URLSearchParams();
	if (options.category) params.set('category', options.category);
	const query = params.toString();

	const response = await fetch(`/api/user/profile/${encodeURIComponent(userId)}/news${query ? `?${query}` : ''}`, {
		method: 'GET',
		headers: { 'Content-Type': 'application/json' },
		signal: options.signal
	});

	if (!response.ok) {
		const errorMsg = `HTTP error ${response.status} for fetching news`;
		LogError(errorMsg);
		return { ok: false, error: new Error(errorMsg) };
	}

	const data: ApiResponseBase<NewsItem[]> = await response.json();
	if (!data?.success) {
		const errorMsg = `API error for fetching news: ${data?.errorMessage ?? 'Unknown error'}`;
		LogError(errorMsg);
		return { ok: false, error: new Error(errorMsg) };
	}

	return { ok: true, value: data.data ?? [] };
};
