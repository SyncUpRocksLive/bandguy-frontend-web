import { writable } from 'svelte/store';
import { ownerLibrarySource, type LibrarySource } from '@/Support/Services/LibrarySource';

/**
 * The library views currently read from. The orchestrator switches it to the host's library for the duration of
 * a jam and back to the local library afterwards; views subscribe so their queries refetch on the switch.
 */
export const librarySource = writable<LibrarySource>(ownerLibrarySource);
