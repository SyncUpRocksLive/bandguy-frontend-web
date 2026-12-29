import { describe, expect, it } from 'vitest';
import {
	MAX_SONG_CONFIGURATION_BYTES,
	MAX_TRACK_CONFIGURATION_BYTES,
	configurationBytes,
	validateConfigurationSize
} from '@shared/parsers/ConfigurationLimits';

describe('configuration limits', () => {
	it('counts bytes rather than characters', () => {
		expect(configurationBytes('é')).toBe(2);
	});

	it('allows an empty configuration', () => {
		expect(configurationBytes(undefined)).toBe(0);
		expect(validateConfigurationSize(undefined, MAX_TRACK_CONFIGURATION_BYTES, 'Track')).toBeNull();
	});

	it('accepts a configuration at the limit', () => {
		const configuration = 'x'.repeat(MAX_SONG_CONFIGURATION_BYTES);

		expect(validateConfigurationSize(configuration, MAX_SONG_CONFIGURATION_BYTES, 'Song')).toBeNull();
	});

	it('rejects a configuration over the limit', () => {
		const configuration = 'x'.repeat(MAX_SONG_CONFIGURATION_BYTES + 1);

		expect(validateConfigurationSize(configuration, MAX_SONG_CONFIGURATION_BYTES, 'Song')).toBe(
			'Song configuration is too large (max 64 KB).'
		);
	});
});
