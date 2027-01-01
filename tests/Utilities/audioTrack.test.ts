import { describe, expect, it, vi } from 'vitest';
import { AUDIO_MAX_DURATION_SECONDS, isAudioTrack, scanAudioFile } from '../../packages/shared/src/parsers/tracks/AudioTrack';

class FakeAudioContext {
	duration: number;
	closed = false;

	constructor(duration: number) {
		this.duration = duration;
	}

	decodeAudioData(_data: ArrayBuffer, ok?: (buffer: { duration: number }) => void, fail?: (error: Error) => void) {
		if (this.duration > 0) {
			ok?.({ duration: this.duration });
			return Promise.resolve({ duration: this.duration });
		}

		const error = new Error('decode failed');
		fail?.(error);
		return Promise.reject(error);
	}

	close() {
		this.closed = true;
		return Promise.resolve();
	}
}

function fileWithBytes(bytes: number[], name = 'track.mp3') {
	return new File([new Uint8Array(bytes)], name, { type: 'audio/mpeg' });
}

describe('isAudioTrack', () => {
	it('matches the format case-insensitively', () => {
		expect(isAudioTrack({ format: 'Audio' })).toBe(true);
		expect(isAudioTrack({ format: 'AUDIO' })).toBe(true);
		expect(isAudioTrack({ format: 'Lyric' })).toBe(false);
		expect(isAudioTrack({ format: null })).toBe(false);
	});
});

describe('scanAudioFile', () => {
	it('rejects an empty file', async () => {
		const result = await scanAudioFile(new File([], 'empty.mp3', { type: 'audio/mpeg' }));
		expect(result.ok).toBe(false);
	});

	it('rejects a file over the size cap', async () => {
		const file = new File(['x'], 'big.mp3', { type: 'audio/mpeg' });
		Object.defineProperty(file, 'size', { value: 31 * 1024 * 1024 });

		const result = await scanAudioFile(file);
		expect(result.ok).toBe(false);
		expect(result.ok === false && result.error).toContain('30 MB');
	});

	it('rejects a file over a caller-supplied tier cap', async () => {
		const file = new File(['x'], 'big.mp3', { type: 'audio/mpeg' });
		Object.defineProperty(file, 'size', { value: 13 * 1024 * 1024 });

		const result = await scanAudioFile(file, undefined, 12 * 1024 * 1024);
		expect(result.ok).toBe(false);
		expect(result.ok === false && result.error).toContain('12 MB');
	});

	it('rejects bytes that are not mp3 or ogg', async () => {
		const result = await scanAudioFile(fileWithBytes([0x3c, 0x68, 0x74, 0x6d, 0x6c, 0x3e]));
		expect(result.ok).toBe(false);
		expect(result.ok === false && result.error).toContain('mp3, ogg and webm');
	});

	it('accepts a WebM/EBML file', async () => {
		vi.stubGlobal('AudioContext', class {
			constructor() {
				return new FakeAudioContext(30);
			}
		});

		const result = await scanAudioFile(fileWithBytes([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x02]));
		expect(result.ok).toBe(true);
	});

	it('accepts an ID3-tagged mp3 and reports the decoded duration', async () => {
		vi.stubGlobal('AudioContext', class {
			constructor() {
				return new FakeAudioContext(12);
			}
		});

		const result = await scanAudioFile(fileWithBytes([0x49, 0x44, 0x33, 0x03, 0x00, 0x00]));
		expect(result).toEqual({ ok: true, durationSeconds: 12 });
	});

	it('accepts an OggS file and rejects audio that is too long', async () => {
		vi.stubGlobal('AudioContext', class {
			constructor() {
				return new FakeAudioContext(AUDIO_MAX_DURATION_SECONDS + 1);
			}
		});

		const result = await scanAudioFile(fileWithBytes([0x4f, 0x67, 0x67, 0x53, 0x00, 0x02]));
		expect(result.ok).toBe(false);
		expect(result.ok === false && result.error).toContain('longer than');
	});

	it('rejects a file the browser cannot decode', async () => {
		vi.stubGlobal('AudioContext', class {
			constructor() {
				return new FakeAudioContext(0);
			}
		});

		const result = await scanAudioFile(fileWithBytes([0x49, 0x44, 0x33, 0x03, 0x00, 0x00]));
		expect(result.ok).toBe(false);
		expect(result.ok === false && result.error).toContain('decoded');
	});
});
