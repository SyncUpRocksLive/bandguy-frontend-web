import type { LrcIssue } from './LrcGrammar';

export interface Word {
	/** When this segment starts being sung. */
	time: number;
	/** Until the next segment starts (or the end of the line). */
	duration: number;
	text: string;
}

/** A chord change at a point in time, independent of the words in the line. */
export interface ChordEvent {
	time: number;
	chord: string;
}

export interface Line {
	/** Line time: when this line starts playing. */
	time: number;
	duration: number;
	/** Display text - the concatenation of `words[].text`. */
	text: string;
	/**
	 * Word/syllable segments, in order. They tile {@link Line.text} exactly
	 * (`words.map(w => w.text).join('') === text`), so a token in the middle of a
	 * word splits the segment without changing the text. Segments are never empty:
	 * a chord with no word under it is a {@link Line.chords} event only.
	 * Absent for `Basic` lines and for instrumental lines.
	 */
	words?: Word[];
	/**
	 * Harmony timeline for this line. Independent of `words`: a chord may start
	 * on a word, in the middle of one, or while nothing is being sung.
	 */
	chords?: ChordEvent[];
}

/**
 * ID tags (`[ar:]`, `[ti:]`, ...) found at the top of a file. Times are in
 * milliseconds.
 *
 * `length` and `offset` are recorded as written and then ignored: every timing in the app is
 * absolute song time, and cues are built on that same clock. If they are ever honoured, they
 * are applied once to every value and the lyric file is rebuilt - never patched in at display
 * time, which would put lyrics out of step with cues.
 */
export interface LyricMetadata {
	ar?: string;
	ti?: string;
	al?: string;
	by?: string;
	re?: string;
	ve?: string;
	au?: string;
	/** Total track length (`[length:mm:ss.xx]`) in ms. */
	length?: number;
	/** Playback shift (`[offset:+-ms]`) in ms. */
	offset?: number;
	/** Every tag as written, for tags the parser does not model. */
	raw?: Record<string, string>;
}

export enum LyricFormatVersion {
	/**
	 * Only line times: `[00:12.00]hello`. Line time is when the line starts.
	 */
	Basic = 'Basic',
	/**
	 * Line times plus legacy Enhanced-LRC word times: `[00:12.00]<00:12.50>hel<00:13.00>lo`.
	 * Line time is when the line starts (not the end of the previous line).
	 */
	Extended = 'Extended',
	/**
	 * Line times plus brace word/chord times: `[00:12.00]{00:12.50,C}hel{00:13.00,G}lo`.
	 * A chord may appear without a following word; it is then a chord event only.
	 */
	Chords = 'Chords'
}

export interface Lyric {
	lines: Line[];
	type: LyricFormatVersion;
	duration: number;
	/** ID tags from the file header, when present. */
	meta?: LyricMetadata;
	/** Non-fatal problems found while parsing (ignored lines, odd timings). */
	issues?: LrcIssue[];
}
