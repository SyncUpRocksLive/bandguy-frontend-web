/// <reference lib="webworker" />
import { LogError, LogInfo } from '@shared/services/Logger';
import { importDrumTabBytes, type DrumImportOutcome } from './DrumTabImport';

/**
 * Runs the alphaTab source parse off the main thread. The parse and MIDI generation are synchronous, so on the
 * main thread they would block any progress or cancel UI until they finish; here they can be terminated.
 *
 * `console` is the only thing the shared logger needs, so it works unchanged in a worker.
 */
const CONTEXT = 'drum-import-worker';

self.onmessage = async (event: MessageEvent<{ bytes: Uint8Array; sourceName: string }>) => {
	const { bytes, sourceName } = event.data;
	const startedAt = performance.now();

	LogInfo(`${sourceName}: parsing ${bytes.length} bytes off the main thread`, CONTEXT);

	let outcome: DrumImportOutcome;
	try {
		outcome = await importDrumTabBytes(bytes, sourceName);
	} catch (error) {
		const message = error instanceof Error ? error.message : 'The drum-tab importer failed.';
		LogError(`${sourceName}: ${message}`, CONTEXT);
		outcome = { ok: false, error: message };
	}

	const elapsedMs = Math.round(performance.now() - startedAt);
	if (outcome.ok) {
		LogInfo(`${sourceName}: ${outcome.value.tracks.length} track(s) in ${elapsedMs}ms`, CONTEXT);
	} else {
		LogError(`${sourceName}: import failed in ${elapsedMs}ms - ${outcome.error}`, CONTEXT);
	}

	self.postMessage(outcome);
};
