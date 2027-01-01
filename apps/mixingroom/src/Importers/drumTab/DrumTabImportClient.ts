/**
 * Cancellable drum-tab import for the editor.
 *
 * The source score is parsed in a worker (see DrumTabImportWorker.ts) so the main thread stays responsive and
 * cancelling can actually terminate the parse. Tests and any non-worker host use `importDrumTabFile` directly.
 *
 * Every route that cannot use a worker - no `Worker` global, a CSP `worker-src` block, a browser without module
 * workers - falls back to the main thread parse rather than failing the import.
 */
import { LogError, LogInfo, LogVerbose } from '@shared/services/Logger';
import { importDrumTabBytes, type DrumImportOutcome } from './DrumTabImport';

export const DRUM_IMPORT_CANCELLED = 'The import was cancelled.';

const CONTEXT = 'drum-import';

export interface DrumImportProgress {
	stage: 'reading' | 'converting';
	percent: number;
}

export interface CancellableDrumImport {
	outcome: DrumImportOutcome;
	/** False when the parse had to run on the main thread; cancelling cannot interrupt it. */
	usedWorker: boolean;
}

export async function importDrumTabFileCancellable(
	file: File,
	signal?: AbortSignal,
	onProgress?: (progress: DrumImportProgress) => void,
	onMainThreadFallback?: () => void
): Promise<CancellableDrumImport> {
	const cancelled: CancellableDrumImport = { outcome: { ok: false, error: DRUM_IMPORT_CANCELLED }, usedWorker: true };

	if (file.size === 0) return { outcome: { ok: false, error: 'The file is empty.' }, usedWorker: true };
	if (signal?.aborted) return cancelled;

	onProgress?.({ stage: 'reading', percent: 5 });

	let bytes: Uint8Array;
	try {
		bytes = new Uint8Array(await file.arrayBuffer());
	} catch {
		return { outcome: { ok: false, error: 'The file could not be read.' }, usedWorker: true };
	}

	if (signal?.aborted) return cancelled;

	if (typeof Worker === 'undefined') {
		LogInfo(`${file.name}: no Worker support, importing on the main thread`, CONTEXT);
		onMainThreadFallback?.();
		return { outcome: await importDrumTabBytes(bytes, file.name), usedWorker: false };
	}

	let worker: Worker;
	try {
		worker = new Worker(new URL('./DrumTabImportWorker.ts', import.meta.url), { type: 'module' });
	} catch (error) {
		// A CSP `worker-src` block or a browser without module workers throws here; the import still has to work.
		LogError(`${file.name}: worker could not be created (${describe(error)}), importing on the main thread`, CONTEXT);
		onMainThreadFallback?.();
		return { outcome: await importDrumTabBytes(bytes, file.name), usedWorker: false };
	}

	const startedAt = performance.now();
	LogVerbose(`${file.name}: ${bytes.length} bytes handed to the import worker`, CONTEXT);

	const outcome = await new Promise<DrumImportOutcome | null>((resolve) => {
		const finish = (result: DrumImportOutcome | null) => {
			signal?.removeEventListener('abort', cancel);
			worker.terminate();
			resolve(result);
		};
		const cancel = () => {
			LogInfo(`${file.name}: cancelled, worker terminated after ${Math.round(performance.now() - startedAt)}ms`, CONTEXT);
			finish({ ok: false, error: DRUM_IMPORT_CANCELLED });
		};

		signal?.addEventListener('abort', cancel);
		worker.onmessage = (event: MessageEvent<DrumImportOutcome>) => {
			LogVerbose(`${file.name}: worker finished in ${Math.round(performance.now() - startedAt)}ms`, CONTEXT);
			finish(event.data);
		};
		// The worker was created but never ran: a blocked or unsupported module worker usually fails this way.
		worker.onerror = (event) => {
			LogError(`${file.name}: worker failed (${event.message || 'no message'}), importing on the main thread`, CONTEXT);
			finish(null);
		};

		onProgress?.({ stage: 'converting', percent: 50 });
		worker.postMessage({ bytes, sourceName: file.name });
	});

	if (signal?.aborted) return cancelled;
	if (outcome) return { outcome, usedWorker: true };

	onMainThreadFallback?.();
	return { outcome: await importDrumTabBytes(bytes, file.name), usedWorker: false };
}

const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));
