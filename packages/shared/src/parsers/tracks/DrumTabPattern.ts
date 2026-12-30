/**
 * Compact drum-pattern file (`SUDP`) shared by the mixing-room importer and the jam viewer.
 *
 * All integers are little-endian. The format is intentionally small so the API can validate an upload
 * in one pass and the browser can decode it without a notation library.
 */

/** Active drum-tab format. */
export const DRUM_TAB_TRACK_FORMAT = 'DrumTab';
export const DRUM_PATTERN_CONTENT_TYPE = 'application/vnd.syncuprocks.drum-pattern';
export const DRUM_PATTERN_FILE_EXTENSION = '.sudp';
export const DRUM_PATTERN_MAGIC = 'SUDP';
export const DRUM_PATTERN_VERSION = 2;
export const DRUM_PATTERN_PPQ = 480;
export const DRUM_PATTERN_MAX_BYTES = 1024 * 1024;
export const DRUM_PATTERN_MAX_EVENTS = 100_000;
export const DRUM_PATTERN_MAX_BARS = 2000;
export const DRUM_PATTERN_MAX_TEMPOS = 4096;
export const DRUM_PATTERN_MAX_METERS = 4096;
export const DRUM_PATTERN_MAX_SECTIONS = 255;
export const DRUM_PATTERN_MAX_SECTION_NAME_BYTES = 64;
export const DRUM_PATTERN_MAX_TICK = 0x7fffffff;

const HEADER_BYTES = 20;
const TEMPO_BYTES = 6;
const METER_BYTES = 6;
const EVENT_BYTES = 7;
const SECTION_FIXED_BYTES = 5;

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder('utf-8', { fatal: true });

export const DrumLane = {
	HiHat: 0,
	Crash1: 1,
	Crash2: 2,
	Tom1: 3,
	Tom2: 4,
	Tom3: 5,
	Tom4: 6,
	Snare: 7,
	BassDrum: 8
} as const;

export type DrumLaneId = (typeof DrumLane)[keyof typeof DrumLane];

export interface DrumLaneInfo {
	id: DrumLaneId;
	code: string;
	name: string;
}

/** Display order matches the Songsterr-style lane order in the drum-tab design. */
export const DRUM_LANES: readonly DrumLaneInfo[] = [
	{ id: DrumLane.Crash1, code: 'C1', name: 'Crash 1' },
	{ id: DrumLane.Crash2, code: 'C2', name: 'Crash 2' },
	{ id: DrumLane.HiHat, code: 'HH', name: 'Hi-hat' },
	{ id: DrumLane.Tom1, code: 'T1', name: 'High tom' },
	{ id: DrumLane.Tom2, code: 'T2', name: 'Mid tom' },
	{ id: DrumLane.Tom3, code: 'T3', name: 'Floor tom 1' },
	{ id: DrumLane.Tom4, code: 'T4', name: 'Floor tom 2' },
	{ id: DrumLane.Snare, code: 'SN', name: 'Snare' },
	{ id: DrumLane.BassDrum, code: 'BD', name: 'Bass drum' }
];

export const DrumEventFlag = {
	Accent: 1 << 0,
	Open: 1 << 1,
	Ghost: 1 << 2,
	HalfOpen: 1 << 3
} as const;

export const DRUM_EVENT_FLAG_MASK = 0x0f;

export interface DrumHit {
	tick: number;
	lane: DrumLaneId;
	velocity: number;
	flags: number;
}

export interface DrumTempo {
	tick: number;
	bpm: number;
}

export interface DrumMeter {
	tick: number;
	numerator: number;
	denominator: number;
}

export interface DrumSection {
	tick: number;
	name: string;
}

export interface DrumPattern {
	ppq: number;
	barCount: number;
	tempos: DrumTempo[];
	meters: DrumMeter[];
	hits: DrumHit[];
	sections: DrumSection[];
}

export interface DrumBar {
	index: number;
	startTick: number;
	endTick: number;
	numerator: number;
	denominator: number;
}

export type DrumPatternResult =
	| { ok: true; pattern: DrumPattern }
	| { ok: false; error: string };

export type DrumValidationResult = { ok: true } | { ok: false; error: string };

function isPowerOfTwo(value: number): boolean {
	return value > 0 && (value & (value - 1)) === 0;
}

function compareTempo(left: DrumTempo, right: DrumTempo): number {
	return left.tick - right.tick || left.bpm - right.bpm;
}

function compareMeter(left: DrumMeter, right: DrumMeter): number {
	return left.tick - right.tick || left.numerator - right.numerator || left.denominator - right.denominator;
}

function compareHit(left: DrumHit, right: DrumHit): number {
	return left.tick - right.tick || left.lane - right.lane || left.velocity - right.velocity || left.flags - right.flags;
}

function compareSection(left: DrumSection, right: DrumSection): number {
	return left.tick - right.tick || left.name.localeCompare(right.name);
}

export function normaliseDrumPattern(pattern: DrumPattern): DrumPattern {
	return {
		ppq: pattern.ppq,
		barCount: pattern.barCount,
		tempos: [...pattern.tempos].sort(compareTempo),
		meters: [...pattern.meters].sort(compareMeter),
		hits: [...pattern.hits].sort(compareHit),
		sections: [...pattern.sections]
			.map((section) => ({ tick: section.tick, name: section.name.trim() }))
			.filter((section) => section.name.length > 0)
			.sort(compareSection)
	};
}

export function emptyDrumPattern(): DrumPattern {
	return {
		ppq: DRUM_PATTERN_PPQ,
		barCount: 1,
		tempos: [{ tick: 0, bpm: 120 }],
		meters: [{ tick: 0, numerator: 4, denominator: 4 }],
		hits: [],
		sections: []
	};
}

export function validateDrumPatternData(pattern: DrumPattern): DrumValidationResult {
	if (!Number.isInteger(pattern.ppq) || pattern.ppq < 1 || pattern.ppq > 9600)
		return { ok: false, error: 'Invalid drum-pattern PPQ.' };

	if (!Number.isInteger(pattern.barCount) || pattern.barCount < 1 || pattern.barCount > DRUM_PATTERN_MAX_BARS)
		return { ok: false, error: `Drum-pattern bar count must be 1-${DRUM_PATTERN_MAX_BARS}.` };

	if (pattern.tempos.length < 1 || pattern.tempos.length > DRUM_PATTERN_MAX_TEMPOS)
		return { ok: false, error: 'Drum-pattern tempo map is empty or too large.' };
	if (pattern.meters.length < 1 || pattern.meters.length > DRUM_PATTERN_MAX_METERS)
		return { ok: false, error: 'Drum-pattern meter map is empty or too large.' };
	if (pattern.hits.length > DRUM_PATTERN_MAX_EVENTS)
		return { ok: false, error: 'Drum-pattern has too many events.' };

	let previousTick = -1;
	for (const tempo of pattern.tempos) {
		if (!Number.isInteger(tempo.tick) || tempo.tick < 0 || tempo.tick > DRUM_PATTERN_MAX_TICK)
			return { ok: false, error: 'Drum-pattern tempo position is out of range.' };
		if (tempo.tick < previousTick)
			return { ok: false, error: 'Drum-pattern tempo map is not sorted.' };
		if (!Number.isInteger(tempo.bpm) || tempo.bpm < 1 || tempo.bpm > 1000)
			return { ok: false, error: 'Drum-pattern tempo is out of range.' };
		previousTick = tempo.tick;
	}
	if (pattern.tempos[0].tick !== 0)
		return { ok: false, error: 'Drum-pattern tempo map must start at tick 0.' };

	previousTick = -1;
	for (const meter of pattern.meters) {
		if (!Number.isInteger(meter.tick) || meter.tick < 0 || meter.tick > DRUM_PATTERN_MAX_TICK)
			return { ok: false, error: 'Drum-pattern meter position is out of range.' };
		if (meter.tick < previousTick)
			return { ok: false, error: 'Drum-pattern meter map is not sorted.' };
		if (!Number.isInteger(meter.numerator) || meter.numerator < 1 || meter.numerator > 64)
			return { ok: false, error: 'Drum-pattern meter numerator is out of range.' };
		if (!isPowerOfTwo(meter.denominator) || meter.denominator > 64)
			return { ok: false, error: 'Drum-pattern meter denominator must be a power of two (max 64).' };
		previousTick = meter.tick;
	}
	if (pattern.meters[0].tick !== 0)
		return { ok: false, error: 'Drum-pattern meter map must start at tick 0.' };

	previousTick = -1;
	for (const hit of pattern.hits) {
		if (!Number.isInteger(hit.tick) || hit.tick < 0 || hit.tick > DRUM_PATTERN_MAX_TICK)
			return { ok: false, error: 'Drum-pattern event position is out of range.' };
		if (hit.tick < previousTick)
			return { ok: false, error: 'Drum-pattern events are not sorted.' };
		if (!Number.isInteger(hit.lane) || hit.lane < 0 || hit.lane >= DRUM_LANES.length)
			return { ok: false, error: 'Drum-pattern lane is out of range.' };
		if (!Number.isInteger(hit.velocity) || hit.velocity < 1 || hit.velocity > 127)
			return { ok: false, error: 'Drum-pattern velocity must be 1-127.' };
		if (!Number.isInteger(hit.flags) || (hit.flags & ~DRUM_EVENT_FLAG_MASK) !== 0)
			return { ok: false, error: 'Drum-pattern event flags contain reserved bits.' };
		previousTick = hit.tick;
	}

	if (pattern.sections.length > DRUM_PATTERN_MAX_SECTIONS)
		return { ok: false, error: 'Drum-pattern has too many sections.' };

	previousTick = -1;
	for (const section of pattern.sections) {
		if (!Number.isInteger(section.tick) || section.tick < 0 || section.tick > DRUM_PATTERN_MAX_TICK)
			return { ok: false, error: 'Drum-pattern section position is out of range.' };
		if (section.tick < previousTick)
			return { ok: false, error: 'Drum-pattern sections are not sorted.' };
		const nameBytes = utf8Encoder.encode(section.name).length;
		if (nameBytes < 1 || nameBytes > DRUM_PATTERN_MAX_SECTION_NAME_BYTES)
			return { ok: false, error: `Drum-pattern section name must be 1-${DRUM_PATTERN_MAX_SECTION_NAME_BYTES} bytes.` };
		previousTick = section.tick;
	}

	return { ok: true };
}

function asciiBytes(text: string): number[] {
	return [...text].map((character) => character.charCodeAt(0) & 0xff);
}

export function encodeDrumPattern(pattern: DrumPattern): Uint8Array<ArrayBuffer> {
	const normalised = normaliseDrumPattern(pattern);
	const validation = validateDrumPatternData(normalised);
	if (!validation.ok) throw new Error(validation.error);

	const encodedSections = normalised.sections.map((section) => ({
		tick: section.tick,
		name: utf8Encoder.encode(section.name)
	}));
	const sectionBytes = encodedSections.reduce(
		(total, section) => total + SECTION_FIXED_BYTES + section.name.length,
		0
	);
	const totalBytes = HEADER_BYTES
		+ normalised.tempos.length * TEMPO_BYTES
		+ normalised.meters.length * METER_BYTES
		+ normalised.hits.length * EVENT_BYTES
		+ sectionBytes;
	if (totalBytes > DRUM_PATTERN_MAX_BYTES)
		throw new Error('Drum pattern is too large.');

	const bytes = new Uint8Array(totalBytes);
	const view = new DataView(bytes.buffer);
	let offset = 0;

	for (const byte of asciiBytes(DRUM_PATTERN_MAGIC)) bytes[offset++] = byte;
	view.setUint8(offset++, DRUM_PATTERN_VERSION);
	view.setUint8(offset++, 0); // flags
	view.setUint16(offset, normalised.ppq, true); offset += 2;
	view.setUint8(offset++, DRUM_LANES.length);
	view.setUint8(offset++, encodedSections.length);
	view.setUint16(offset, normalised.barCount, true); offset += 2;
	view.setUint16(offset, normalised.tempos.length, true); offset += 2;
	view.setUint16(offset, normalised.meters.length, true); offset += 2;
	view.setUint32(offset, normalised.hits.length, true); offset += 4;

	for (const tempo of normalised.tempos) {
		view.setUint32(offset, tempo.tick, true); offset += 4;
		view.setUint16(offset, tempo.bpm, true); offset += 2;
	}

	for (const meter of normalised.meters) {
		view.setUint32(offset, meter.tick, true); offset += 4;
		view.setUint8(offset++, meter.numerator);
		view.setUint8(offset++, meter.denominator);
	}

	for (const hit of normalised.hits) {
		view.setUint32(offset, hit.tick, true); offset += 4;
		view.setUint8(offset++, hit.lane);
		view.setUint8(offset++, hit.velocity);
		view.setUint8(offset++, hit.flags);
	}

	for (const section of encodedSections) {
		view.setUint32(offset, section.tick, true); offset += 4;
		view.setUint8(offset++, section.name.length);
		bytes.set(section.name, offset); offset += section.name.length;
	}

	if (offset !== totalBytes) throw new Error('Drum pattern encoding failed.');
	return bytes;
}

export function validateDrumPatternBytes(bytes: Uint8Array): DrumValidationResult {
	if (bytes.byteLength < HEADER_BYTES)
		return { ok: false, error: 'Drum pattern is truncated.' };
	if (bytes.byteLength > DRUM_PATTERN_MAX_BYTES)
		return { ok: false, error: 'Drum pattern is too large.' };

	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
	if (magic !== DRUM_PATTERN_MAGIC)
		return { ok: false, error: 'Not a SyncUpRocks drum pattern.' };

	const version = view.getUint8(4);
	if (version !== 1 && version !== DRUM_PATTERN_VERSION)
		return { ok: false, error: `Unsupported drum-pattern version ${version}.` };

	if (view.getUint8(5) !== 0)
		return { ok: false, error: 'Drum-pattern header flags are reserved.' };

	const ppq = view.getUint16(6, true);
	if (ppq < 1 || ppq > 9600)
		return { ok: false, error: 'Drum-pattern PPQ is out of range.' };

	if (view.getUint8(8) !== DRUM_LANES.length)
		return { ok: false, error: 'Drum-pattern lane count is unsupported.' };

	const sectionCount = view.getUint8(9);
	if (version === 1 && sectionCount !== 0)
		return { ok: false, error: 'Drum-pattern reserved header byte must be zero.' };
	if (sectionCount > DRUM_PATTERN_MAX_SECTIONS)
		return { ok: false, error: 'Drum-pattern has too many sections.' };

	const barCount = view.getUint16(10, true);
	if (barCount < 1 || barCount > DRUM_PATTERN_MAX_BARS)
		return { ok: false, error: `Drum-pattern bar count must be 1-${DRUM_PATTERN_MAX_BARS}.` };

	const tempoCount = view.getUint16(12, true);
	const meterCount = view.getUint16(14, true);
	const eventCount = view.getUint32(16, true);

	if (tempoCount < 1 || tempoCount > DRUM_PATTERN_MAX_TEMPOS)
		return { ok: false, error: 'Drum-pattern tempo map is empty or too large.' };
	if (meterCount < 1 || meterCount > DRUM_PATTERN_MAX_METERS)
		return { ok: false, error: 'Drum-pattern meter map is empty or too large.' };
	if (eventCount > DRUM_PATTERN_MAX_EVENTS)
		return { ok: false, error: 'Drum-pattern has too many events.' };

	const expectedBytes = HEADER_BYTES
		+ tempoCount * TEMPO_BYTES
		+ meterCount * METER_BYTES
		+ eventCount * EVENT_BYTES;
	if (bytes.byteLength < expectedBytes)
		return { ok: false, error: 'Drum-pattern length does not match its header.' };

	let offset = HEADER_BYTES;
	let previousTick = -1;

	for (let index = 0; index < tempoCount; index += 1) {
		const tick = view.getUint32(offset, true); offset += 4;
		const bpm = view.getUint16(offset, true); offset += 2;
		if (tick > DRUM_PATTERN_MAX_TICK) return { ok: false, error: 'Drum-pattern tempo position is out of range.' };
		if (tick < previousTick) return { ok: false, error: 'Drum-pattern tempo map is not sorted.' };
		if (bpm < 1 || bpm > 1000) return { ok: false, error: 'Drum-pattern tempo is out of range.' };
		previousTick = tick;
	}
	if (view.getUint32(HEADER_BYTES, true) !== 0)
		return { ok: false, error: 'Drum-pattern tempo map must start at tick 0.' };

	previousTick = -1;
	for (let index = 0; index < meterCount; index += 1) {
		const tick = view.getUint32(offset, true); offset += 4;
		const numerator = view.getUint8(offset++);
		const denominator = view.getUint8(offset++);
		if (tick > DRUM_PATTERN_MAX_TICK) return { ok: false, error: 'Drum-pattern meter position is out of range.' };
		if (tick < previousTick) return { ok: false, error: 'Drum-pattern meter map is not sorted.' };
		if (numerator < 1 || numerator > 64) return { ok: false, error: 'Drum-pattern meter numerator is out of range.' };
		if (!isPowerOfTwo(denominator) || denominator > 64)
			return { ok: false, error: 'Drum-pattern meter denominator must be a power of two (max 64).' };
		previousTick = tick;
	}
	if (view.getUint32(HEADER_BYTES + tempoCount * TEMPO_BYTES, true) !== 0)
		return { ok: false, error: 'Drum-pattern meter map must start at tick 0.' };

	previousTick = -1;
	for (let index = 0; index < eventCount; index += 1) {
		const tick = view.getUint32(offset, true); offset += 4;
		const lane = view.getUint8(offset++);
		const velocity = view.getUint8(offset++);
		const flags = view.getUint8(offset++);
		if (tick > DRUM_PATTERN_MAX_TICK) return { ok: false, error: 'Drum-pattern event position is out of range.' };
		if (tick < previousTick) return { ok: false, error: 'Drum-pattern events are not sorted.' };
		if (lane >= DRUM_LANES.length) return { ok: false, error: 'Drum-pattern lane is out of range.' };
		if (velocity < 1 || velocity > 127) return { ok: false, error: 'Drum-pattern velocity must be 1-127.' };
		if ((flags & ~DRUM_EVENT_FLAG_MASK) !== 0)
			return { ok: false, error: 'Drum-pattern event flags contain reserved bits.' };
		previousTick = tick;
	}

	previousTick = -1;
	for (let index = 0; index < sectionCount; index += 1) {
		if (offset + SECTION_FIXED_BYTES > bytes.byteLength)
			return { ok: false, error: 'Drum-pattern length does not match its header.' };
		const tick = view.getUint32(offset, true); offset += 4;
		const nameLength = view.getUint8(offset++);
		if (tick > DRUM_PATTERN_MAX_TICK) return { ok: false, error: 'Drum-pattern section position is out of range.' };
		if (tick < previousTick) return { ok: false, error: 'Drum-pattern sections are not sorted.' };
		if (nameLength < 1 || nameLength > DRUM_PATTERN_MAX_SECTION_NAME_BYTES)
			return { ok: false, error: `Drum-pattern section name must be 1-${DRUM_PATTERN_MAX_SECTION_NAME_BYTES} bytes.` };
		if (offset + nameLength > bytes.byteLength)
			return { ok: false, error: 'Drum-pattern length does not match its header.' };
		try {
			utf8Decoder.decode(bytes.subarray(offset, offset + nameLength));
		} catch {
			return { ok: false, error: 'Drum-pattern section name is not valid UTF-8.' };
		}
		offset += nameLength;
		previousTick = tick;
	}

	if (offset !== bytes.byteLength)
		return { ok: false, error: 'Drum-pattern length does not match its header.' };

	return { ok: true };
}

export function decodeDrumPattern(bytes: Uint8Array): DrumPatternResult {
	const validation = validateDrumPatternBytes(bytes);
	if (!validation.ok) return validation;

	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const version = view.getUint8(4);
	const ppq = view.getUint16(6, true);
	const sectionCount = view.getUint8(9);
	const barCount = view.getUint16(10, true);
	const tempoCount = view.getUint16(12, true);
	const meterCount = view.getUint16(14, true);
	const eventCount = view.getUint32(16, true);

	let offset = HEADER_BYTES;
	const tempos: DrumTempo[] = [];
	const meters: DrumMeter[] = [];
	const hits: DrumHit[] = [];
	const sections: DrumSection[] = [];

	for (let index = 0; index < tempoCount; index += 1) {
		tempos.push({ tick: view.getUint32(offset, true), bpm: view.getUint16(offset + 4, true) });
		offset += TEMPO_BYTES;
	}
	for (let index = 0; index < meterCount; index += 1) {
		meters.push({
			tick: view.getUint32(offset, true),
			numerator: view.getUint8(offset + 4),
			denominator: view.getUint8(offset + 5)
		});
		offset += METER_BYTES;
	}
	for (let index = 0; index < eventCount; index += 1) {
		hits.push({
			tick: view.getUint32(offset, true),
			lane: view.getUint8(offset + 4) as DrumLaneId,
			velocity: view.getUint8(offset + 5),
			flags: view.getUint8(offset + 6)
		});
		offset += EVENT_BYTES;
	}
	if (version >= 2) {
		for (let index = 0; index < sectionCount; index += 1) {
			const tick = view.getUint32(offset, true); offset += 4;
			const nameLength = view.getUint8(offset++);
			const name = utf8Decoder.decode(bytes.subarray(offset, offset + nameLength));
			offset += nameLength;
			sections.push({ tick, name });
		}
	}

	return { ok: true, pattern: { ppq, barCount, tempos, meters, hits, sections } };
}

/** One bar per entry, advanced by the meter map. Used by the editor ruler and the playhead. */
export function buildDrumBars(pattern: DrumPattern): DrumBar[] {
	const meters = [...pattern.meters].sort(compareMeter);
	const bars: DrumBar[] = [];
	let tick = 0;

	for (let index = 0; index < pattern.barCount; index += 1) {
		let meter = meters[0];
		for (const candidate of meters) {
			if (candidate.tick > tick) break;
			meter = candidate;
		}

		const barTicks = meter.numerator * (4 * pattern.ppq) / meter.denominator;
		const roundedBarTicks = Math.max(1, Math.round(barTicks));
		bars.push({
			index,
			startTick: tick,
			endTick: tick + roundedBarTicks,
			numerator: meter.numerator,
			denominator: meter.denominator
		});
		tick += roundedBarTicks;
	}

	return bars;
}

export function tempoAtTick(pattern: DrumPattern, tick: number): number {
	let bpm = pattern.tempos[0]?.bpm ?? 120;
	for (const tempo of pattern.tempos) {
		if (tempo.tick > tick) break;
		bpm = tempo.bpm;
	}
	return bpm;
}

export function tickToMilliseconds(pattern: DrumPattern, tick: number): number {
	const target = Math.max(0, tick);
	let milliseconds = 0;
	let segmentStart = 0;
	let bpm = pattern.tempos[0]?.bpm ?? 120;

	for (const tempo of pattern.tempos) {
		if (tempo.tick > target) break;
		if (tempo.tick > segmentStart) {
			milliseconds += ((tempo.tick - segmentStart) / pattern.ppq) * (60_000 / bpm);
			segmentStart = tempo.tick;
		}
		bpm = tempo.bpm;
	}

	milliseconds += ((target - segmentStart) / pattern.ppq) * (60_000 / bpm);
	return milliseconds;
}

export function millisecondsToTick(pattern: DrumPattern, milliseconds: number): number {
	const target = Math.max(0, milliseconds);
	let tick = 0;
	let millisecondsAtSegment = 0;
	let bpm = pattern.tempos[0]?.bpm ?? 120;

	for (const tempo of pattern.tempos) {
		const segmentMs = millisecondsAtSegment + ((tempo.tick - tick) / pattern.ppq) * (60_000 / bpm);
		if (segmentMs > target) break;
		millisecondsAtSegment = segmentMs;
		tick = tempo.tick;
		bpm = tempo.bpm;
	}

	return Math.max(0, Math.round(tick + ((target - millisecondsAtSegment) / (60_000 / bpm)) * pattern.ppq));
}

export function tickToStep(pattern: DrumPattern, tick: number): number {
	return Math.max(0, Math.floor(tick / (pattern.ppq / 4)));
}
