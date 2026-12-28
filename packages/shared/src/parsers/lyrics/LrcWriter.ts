import type { ChordEvent, Line, Lyric, LyricMetadata, Word } from './Lyrics';
import { formatLrcTime, stripLrcTokens } from './LrcGrammar';

const KNOWN_TAG_ORDER = ['ar', 'ti', 'al', 'by', 're', 've', 'au', 'length', 'offset'] as const;

function metadataEntries(meta: LyricMetadata | undefined): Map<string, string> {
	const entries = new Map<string, string>();
	if (!meta) return entries;

	for (const [tag, value] of Object.entries(meta.raw ?? {})) {
		entries.set(tag.toLowerCase(), value);
	}

	const typed: [string, string | undefined][] = [
		['ar', meta.ar],
		['ti', meta.ti],
		['al', meta.al],
		['by', meta.by],
		['re', meta.re],
		['ve', meta.ve],
		['au', meta.au],
		['length', meta.length === undefined ? undefined : formatLrcTime(meta.length)],
		['offset', meta.offset === undefined ? undefined : `${meta.offset >= 0 ? '+' : ''}${meta.offset}`]
	];

	for (const [tag, value] of typed) {
		if (value !== undefined && !entries.has(tag)) entries.set(tag, value);
	}

	return entries;
}

function serializeMetadata(lyric: Lyric): string[] {
	const entries = metadataEntries(lyric.meta);
	const lines: string[] = [];

	for (const tag of KNOWN_TAG_ORDER) {
		const value = entries.get(tag);
		if (value === undefined) continue;
		lines.push(`[${tag}:${value}]`);
		entries.delete(tag);
	}

	for (const [tag, value] of entries) lines.push(`[${tag}:${value}]`);

	return lines;
}

function chordToken(chord: ChordEvent): string {
	return `{${formatLrcTime(chord.time)},${chord.chord}}`;
}

function wordToken(word: Word, chord: ChordEvent | undefined): string {
	return chord ? `{${formatLrcTime(word.time)},${chord.chord}}` : `{${formatLrcTime(word.time)}}`;
}

function serializeWords(line: Line, words: Word[], chords: ChordEvent[]): string {
	let out = `[${formatLrcTime(line.time)}]`;
	let chordIndex = 0;

	for (const word of words) {
		while (chordIndex < chords.length && chords[chordIndex].time < word.time) {
			out += chordToken(chords[chordIndex]);
			chordIndex += 1;
		}

		const atWordTime: ChordEvent[] = [];
		while (chordIndex < chords.length && chords[chordIndex].time === word.time) {
			atWordTime.push(chords[chordIndex]);
			chordIndex += 1;
		}

		for (let i = 0; i < atWordTime.length - 1; i += 1) out += chordToken(atWordTime[i]);
		out += wordToken(word, atWordTime[atWordTime.length - 1]);
		out += stripLrcTokens(word.text);
	}

	while (chordIndex < chords.length) {
		out += chordToken(chords[chordIndex]);
		chordIndex += 1;
	}

	return out;
}

function serializeLine(line: Line): string {
	const words = line.words ?? [];
	const chords = [...(line.chords ?? [])].sort((left, right) => left.time - right.time);

	if (words.length > 0) return serializeWords(line, words, chords);

	let out = `[${formatLrcTime(line.time)}]${stripLrcTokens(line.text)}`;
	for (const chord of chords) out += chordToken(chord);
	return out;
}

/**
 * Writes the lyric model back to canonical LRC. Lines with words use brace timings; lines without
 * words stay line-timed. Metadata is written from `meta.raw` first, so round-trips keep unusual tags.
 */
export function serializeLyrics(lyric: Lyric): string {
	const lines = [...serializeMetadata(lyric)];
	for (const line of lyric.lines) lines.push(serializeLine(line));
	return lines.join('\n');
}
