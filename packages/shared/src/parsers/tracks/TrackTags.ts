export const TRACK_TAGS_CONFIG_KEY = 'tags';
export const MIN_TRACK_TAG_LENGTH = 1;
export const MAX_TRACK_TAG_LENGTH = 10;
export const MAX_TRACK_TAGS = 8;

const TAG_PATTERN = /^[a-z0-9]+$/u;

export interface TrackTagsParseResult {
	tags: string[];
	invalid: string[];
	overflow: number;
}

function configurationObject(raw: string | undefined): Record<string, unknown> {
	if (!raw) return {};

	try {
		const parsed: unknown = JSON.parse(raw);
		return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
			? (parsed as Record<string, unknown>)
			: {};
	} catch {
		return {};
	}
}

function tagSource(value: unknown): string {
	if (Array.isArray(value)) return value.filter((tag): tag is string => typeof tag === 'string').join(',');
	return typeof value === 'string' ? value : '';
}

export function parseTrackTagsInput(raw: string): TrackTagsParseResult {
	const tags: string[] = [];
	const invalid: string[] = [];
	const seen = new Set<string>();
	let overflow = 0;

	for (const part of raw.split(',')) {
		const tag = part.trim().toLowerCase();
		if (!tag) continue;

		if (tag.length < MIN_TRACK_TAG_LENGTH
			|| tag.length > MAX_TRACK_TAG_LENGTH
			|| !TAG_PATTERN.test(tag)) {
			invalid.push(part.trim());
			continue;
		}

		if (seen.has(tag)) continue;

		if (tags.length >= MAX_TRACK_TAGS) {
			overflow += 1;
			continue;
		}

		seen.add(tag);
		tags.push(tag);
	}

	return { tags, invalid, overflow };
}

export function readTrackTags(configuration: string | undefined): string[] {
	const document = configurationObject(configuration);
	return parseTrackTagsInput(tagSource(document[TRACK_TAGS_CONFIG_KEY])).tags;
}

export function writeTrackTags(configuration: string | undefined, tags: string[]): string {
	const document = configurationObject(configuration);
	const normalized = parseTrackTagsInput(tags.join(',')).tags;

	if (normalized.length > 0) document[TRACK_TAGS_CONFIG_KEY] = normalized;
	else delete document[TRACK_TAGS_CONFIG_KEY];

	return JSON.stringify(document);
}

export function formatTrackTags(tags: string[]): string {
	return tags.join(', ');
}

export function sameTrackTags(left: string[], right: string[]): boolean {
	return left.length === right.length && left.every((tag, index) => tag === right[index]);
}
