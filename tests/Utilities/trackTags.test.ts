import { expect, test } from 'vitest';
import {
	formatTrackTags,
	MAX_TRACK_TAGS,
	parseTrackTagsInput,
	readTrackTags,
	sameTrackTags,
	writeTrackTags
} from '@shared/parsers/tracks/TrackTags';

test('normalizes a comma separated list', () => {
	expect(parseTrackTagsInput(' Phil, BOB, drums, bass, tony ').tags).toEqual([
		'phil',
		'bob',
		'drums',
		'bass',
		'tony'
	]);
});

test('drops duplicates and invalid tags', () => {
	const result = parseTrackTagsInput('phil, PHIL, back ing, drums!, a-very-long-tag, bob');
	expect(result.tags).toEqual(['phil', 'bob']);
	expect(result.invalid).toEqual(['back ing', 'drums!', 'a-very-long-tag']);
});

test('caps the number of tags', () => {
	const result = parseTrackTagsInput('a,b,c,d,e,f,g,h,i,j');
	expect(result.tags).toHaveLength(MAX_TRACK_TAGS);
	expect(result.overflow).toBe(2);
});

test('reads tags from an array or a legacy comma string', () => {
	expect(readTrackTags(JSON.stringify({ tags: ['Phil', 'DRUMS'] }))).toEqual(['phil', 'drums']);
	expect(readTrackTags(JSON.stringify({ tags: 'phil, drums' }))).toEqual(['phil', 'drums']);
	expect(readTrackTags(undefined)).toEqual([]);
	expect(readTrackTags('{')).toEqual([]);
});

test('writes tags without dropping existing configuration', () => {
	const configuration = JSON.stringify({ schemaVersion: 1, markers: [], displayRows: 4 });
	const saved = JSON.parse(writeTrackTags(configuration, ['Phil', 'drums']));

	expect(saved).toEqual({
		schemaVersion: 1,
		markers: [],
		displayRows: 4,
		tags: ['phil', 'drums']
	});
});

test('removes the tags key when the list is empty', () => {
	const saved = JSON.parse(writeTrackTags(JSON.stringify({ displayRows: 4, tags: ['phil'] }), []));
	expect(saved).toEqual({ displayRows: 4 });
});

test('formats and compares tag lists', () => {
	expect(formatTrackTags(['phil', 'drums'])).toBe('phil, drums');
	expect(sameTrackTags(['phil'], ['phil'])).toBe(true);
	expect(sameTrackTags(['phil'], ['drums'])).toBe(false);
});
