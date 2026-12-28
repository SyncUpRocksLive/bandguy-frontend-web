import type { ChordEvent, Line, Lyric } from '@shared/parsers/lyrics/Lyrics';
import { LyricFormatVersion } from '@shared/parsers/lyrics/Lyrics';

/** A chord change with the time window in which it is the current chord. */
export interface ChordMark {
	chord: string;
	time: number;
	end: number;
}

/** A sung segment with the chords that belong above it. */
export interface DisplayCell {
	text: string;
	time: number;
	duration: number;
	chords: ChordMark[];
}

/** A line prepared for rendering. Empty lines are dropped before this point. */
export interface DisplayLine {
	time: number;
	duration: number;
	text: string;
	/** Sung segments in order. Empty for `Basic` and instrumental lines. */
	cells: DisplayCell[];
	/** Every chord change of the line, in order. */
	chords: ChordMark[];
	/** True when the line has lyrics text (as opposed to chords only). */
	hasText: boolean;
	/** Render the chord row at all - true for chord files, so rows line up. */
	showChords: boolean;
}

function buildChordMarks(line: Line): ChordMark[] {
	const events: ChordEvent[] = line.chords ?? [];
	return events.map((event, index) => ({
		chord: event.chord,
		time: event.time,
		end: index + 1 < events.length ? events[index + 1].time : line.time + line.duration
	}));
}

/**
 * Chords keep their own timeline in the data and light up at their own time.
 * For the chord row they are placed above the segment that starts at (or just
 * after) the change - the syllable the chord is played into, which is how a
 * chord chart reads. A change after the last segment stays on the last segment.
 */
export function buildDisplayLine(line: Line, showChords: boolean): DisplayLine | null {
	const marks = buildChordMarks(line);
	const words = line.words ?? [];

	if (words.length === 0) {
		if (line.text.length > 0) {
			// Basic line: plain text, no segments and no chord row.
			return { time: line.time, duration: line.duration, text: line.text, cells: [], chords: marks, hasText: true, showChords: false };
		}

		// Instrumental line: only worth rendering when it carries chord changes.
		if (marks.length === 0) {
			return null;
		}

		return { time: line.time, duration: line.duration, text: '', cells: [], chords: marks, hasText: false, showChords };
	}

	const cells: DisplayCell[] = words.map((word) => ({
		text: word.text,
		time: word.time,
		duration: word.duration,
		chords: []
	}));

	for (const mark of marks) {
		let index = cells.findIndex((cell) => cell.time >= mark.time);
		if (index < 0) {
			index = cells.length - 1;
		}

		cells[index].chords.push(mark);
	}

	return { time: line.time, duration: line.duration, text: line.text, cells, chords: marks, hasText: true, showChords };
}

/** Display lines for a whole lyric: rendered lines only, in order. */
export function buildDisplayLines(lyrics: Lyric): DisplayLine[] {
	const showChords = lyrics.type === LyricFormatVersion.Chords;

	return lyrics.lines
		.map((line) => buildDisplayLine(line, showChords))
		.filter((line): line is DisplayLine => line !== null);
}

/** A visible slot: a fixed number of lines that keeps its place while it plays. */
export interface DisplayGroup {
	/** Slot the group occupies, `groupIndex % visibleGroups`. Never changes for a group. */
	row: number;
	/** Monotonic index of the group, used as the render key. */
	key: number;
	start: number;
	end: number;
	duration: number;
	lines: DisplayLine[];
}

/** Split display lines into groups of `linesPerGroup`, each pinned to a slot. */
export function buildGroups(lines: DisplayLine[], songDuration: number, linesPerGroup: number, visibleGroups: number): DisplayGroup[] {
	const groups: DisplayGroup[] = [];

	for (let i = 0; i < lines.length; i++) {
		const key = Math.floor(i / linesPerGroup);
		let group = groups[key];

		if (!group) {
			group = { row: key % visibleGroups, key, start: lines[i].time, end: lines[i].time, duration: 0, lines: [] };
			groups.push(group);
		}

		group.lines.push(lines[i]);
		group.end = i + 1 < lines.length ? lines[i + 1].time : Math.max(songDuration, lines[i].time);
	}

	for (const group of groups) {
		group.duration = group.end - group.start;
	}

	return groups;
}

/**
 * The window of groups on screen. A group keeps its slot for as long as it is
 * visible - the group that becomes current stays where it is and the next group
 * takes the free slot, so lines never jump from the bottom to the top. The
 * returned order is top-to-bottom, i.e. by slot.
 */
export function visibleGroupsAt(groups: DisplayGroup[], playTick: number, visibleGroups: number): DisplayGroup[] {
	if (groups.length === 0) {
		return [];
	}

	let index = groups.findIndex((group) => playTick < group.end);
	if (index < 0) {
		index = groups.length - 1;
	}

	return groups.slice(index, index + visibleGroups).sort((a, b) => a.row - b.row);
}

/**
 * Opacity for a queued group. A group is cued when the group before it starts
 * playing, so it fades in over exactly that window: a short group fades in fast,
 * a long one fades in slowly, and it is fully visible by its first line.
 */
/** A queued group is visible but dim, so the slot is never empty. */
const QueuedAlpha = 0.3;

export function groupAlpha(groups: DisplayGroup[], index: number, playTick: number): number {
	const group = groups[index];
	if (!group) {
		return 1;
	}

	const remaining = group.start - playTick;
	if (remaining <= 0) {
		// playing, or already finished
		return 1;
	}

	const previous = groups[index - 1];
	const cuedAt = previous ? previous.start : 0;
	const span = group.start - cuedAt;
	if (span <= 0) {
		return 1;
	}

	const progress = Math.min(1, Math.max(0, (playTick - cuedAt) / span));

	return QueuedAlpha + (1 - QueuedAlpha) * progress;
}
