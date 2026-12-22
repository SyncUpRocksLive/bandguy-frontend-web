/**
 * Minimal toast/notification store.
 *
 * Usage:
 *   import { toast } from '@shared/ui/stores/Toasts.svelte';
 *   toast.error('Could not save "Intro"', 'Unsupported character on line 3');
 *
 * Rendered by `@shared/ui/components/ToastHost.svelte` (mount it once per app).
 */

export type ToastLevel = 'error' | 'warning' | 'info' | 'success';

export interface Toast {
	id: number;
	level: ToastLevel;
	message: string;
	details?: string;
}

/** Errors stay long enough to read; successes get out of the way. */
const DEFAULT_TIMEOUT_MS: Record<ToastLevel, number> = {
	error: 15000,
	warning: 10000,
	info: 6000,
	success: 4000
};

class ToastService {
	toasts = $state<Toast[]>([]);

	#nextId = 1;
	#timers = new Map<number, ReturnType<typeof setTimeout>>();

	show(message: string, level: ToastLevel = 'info', details?: string, timeoutMs = DEFAULT_TIMEOUT_MS[level]): number {
		const id = this.#nextId++;

		this.toasts = [...this.toasts, { id, level, message, details }];

		if (timeoutMs > 0) {
			this.#timers.set(
				id,
				setTimeout(() => this.dismiss(id), timeoutMs)
			);
		}

		return id;
	}

	error(message: string, details?: string, timeoutMs = DEFAULT_TIMEOUT_MS.error): number {
		return this.show(message, 'error', details, timeoutMs);
	}

	warning(message: string, details?: string, timeoutMs = DEFAULT_TIMEOUT_MS.warning): number {
		return this.show(message, 'warning', details, timeoutMs);
	}

	info(message: string, details?: string, timeoutMs = DEFAULT_TIMEOUT_MS.info): number {
		return this.show(message, 'info', details, timeoutMs);
	}

	success(message: string, details?: string, timeoutMs = DEFAULT_TIMEOUT_MS.success): number {
		return this.show(message, 'success', details, timeoutMs);
	}

	dismiss(id: number) {
		const timer = this.#timers.get(id);
		if (timer !== undefined) {
			clearTimeout(timer);
			this.#timers.delete(id);
		}

		this.toasts = this.toasts.filter((item) => item.id !== id);
	}

	clear() {
		for (const id of [...this.#timers.keys()]) {
			this.dismiss(id);
		}

		this.toasts = [];
	}
}

export const toast = new ToastService();
