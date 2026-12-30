import {
	DRUM_PATTERN_MAX_BARS,
	DRUM_PATTERN_MAX_SECTION_NAME_BYTES,
	DRUM_PATTERN_MAX_SECTIONS,
	DRUM_PATTERN_PPQ,
	DrumEventFlag,
	DrumLane,
	type DrumHit,
	type DrumLaneId,
	type DrumMeter,
	type DrumPattern,
	type DrumSection,
	type DrumTempo
} from '@shared/parsers/tracks/DrumTabPattern';

export const DRUM_IMPORTER_VERSION = 3;
// Source scores are parsed in the browser and never uploaded, so this is a memory/UI guard only.
// The compact pattern that is uploaded has its own 1 MB cap.
export const DRUM_IMPORT_MAX_BYTES = 64 * 1024 * 1024;
export const DRUM_IMPORT_ACCEPT = '.gp3,.gp4,.gp5,.gpx,.gp,.musicxml,.xml,.mxl';

const utf8Encoder = new TextEncoder();

export interface DrumMidiNote {
	tick: number;
	midi: number;
	velocity: number;
}

export interface DrumMidiTempo {
	tick: number;
	bpm: number;
}

export interface DrumMidiMeter {
	tick: number;
	numerator: number;
	denominator: number;
}

export interface DrumMidiSection {
	tick: number;
	name: string;
}

export interface RawDrumMidi {
	ppq: number;
	endTick: number;
	notes: DrumMidiNote[];
	tempos: DrumMidiTempo[];
	meters: DrumMidiMeter[];
	sections?: DrumMidiSection[];
	/** Source articulation name by MIDI note/articulation id, when alphaTab exposes one. */
	noteNames?: Record<number, string>;
}

export interface DrumMidiMapping {
	lane: DrumLaneId;
	flags: number;
	warning?: string;
}

export interface DrumUnsupportedNote {
	midi: number;
	name: string;
	count: number;
}

export interface DrumSourceTrack {
	index: number;
	name: string;
	pattern: DrumPattern;
	warnings: string[];
	unsupported: DrumUnsupportedNote[];
}

export interface DrumImportResult {
	sourceName: string;
	sourceExtension: string;
	tracks: DrumSourceTrack[];
}

export type DrumImportOutcome =
	| { ok: true; value: DrumImportResult }
	| { ok: false; error: string };

const GM_DRUM_NAMES: Record<number, string> = {
	35: 'Acoustic bass drum',
	36: 'Bass drum 1',
	37: 'Side stick',
	38: 'Acoustic snare',
	39: 'Hand clap',
	40: 'Electric snare',
	41: 'Low floor tom',
	42: 'Closed hi-hat',
	43: 'High floor tom',
	44: 'Pedal hi-hat',
	45: 'Low tom',
	46: 'Open hi-hat',
	47: 'Low-mid tom',
	48: 'Hi-mid tom',
	49: 'Crash cymbal 1',
	50: 'High tom',
	51: 'Ride cymbal 1',
	52: 'Chinese cymbal',
	53: 'Ride bell',
	54: 'Tambourine',
	55: 'Splash cymbal',
	56: 'Cowbell',
	57: 'Crash cymbal 2',
	58: 'Vibraslap',
	59: 'Ride cymbal 2',
	60: 'Hi bongo',
	61: 'Low bongo',
	62: 'Mute hi conga',
	63: 'Open hi conga',
	64: 'Low conga',
	65: 'High timbale',
	66: 'Low timbale',
	67: 'High agogo',
	68: 'Low agogo',
	69: 'Cabasa',
	70: 'Maracas',
	75: 'Claves',
	76: 'Hi wood block',
	77: 'Low wood block',
	80: 'Mute triangle',
	81: 'Open triangle'
};

function warningForMidi(midi: number): string | undefined {
	if (midi === 51 || midi === 53 || midi === 59) return 'Ride mapped to the hi-hat lane (no ride lane in the MVP format).';
	if (midi === 52 || midi === 55) return 'China/splash mapped to the crash 2 lane (no separate cymbal lane in the MVP format).';
	return undefined;
}

/**
 * GM drum-note mapping for the nine MVP lanes. Articulations the format cannot represent are reported,
 * not silently dropped.
 */
function withVelocityFlags(flags: number, velocity: number): number {
	if (velocity >= 112) flags |= DrumEventFlag.Accent;
	if (velocity <= 50) flags |= DrumEventFlag.Ghost;
	return flags;
}

/**
 * Fallback for source articulations that use a non-GM MIDI key. alphaTab's Guitar Pro kit, for
 * example, uses id 92 for a half-open hi-hat. Names are only trusted for sounds the nine lanes can
 * represent; everything else is still reported as unsupported.
 */
export function mapDrumArticulationName(name: string, velocity: number): DrumMidiMapping | null {
	const normalized = name.trim().toLowerCase();
	if (!normalized) return null;

	// alphaTab sometimes exposes only a generic articulation label such as "Percussion 92".
	const genericId = /^percussion\s+(\d+)\b/u.exec(normalized);
	if (genericId) {
		const id = Number(genericId[1]);
		return mapDrumArticulationId(id, velocity) ?? mapDrumMidiNote(id, velocity);
	}

	let lane: DrumLaneId;
	let flags = 0;
	let warning: string | undefined;

	if (/(hi[- ]?hat|charley)/u.test(normalized)) {
		lane = DrumLane.HiHat;
		if (normalized.includes('half')) flags |= DrumEventFlag.HalfOpen;
		else if (normalized.includes('open')) flags |= DrumEventFlag.Open;
	} else if (normalized.includes('ride')) {
		lane = DrumLane.HiHat;
		warning = 'Ride mapped to the hi-hat lane (no ride lane in the MVP format).';
	} else if (normalized.includes('china') || normalized.includes('splash')) {
		lane = DrumLane.Crash2;
		warning = 'China/splash mapped to the crash 2 lane (no separate cymbal lane in the MVP format).';
	} else if (normalized.includes('crash')) {
		lane = /(high|1)/u.test(normalized) ? DrumLane.Crash1 : DrumLane.Crash2;
	} else if (/(snare|side stick|rim ?shot)/u.test(normalized)) {
		lane = DrumLane.Snare;
	} else if (/(kick|bass drum)/u.test(normalized)) {
		lane = DrumLane.BassDrum;
	} else if (normalized.includes('tom')) {
		if (normalized.includes('very high') || normalized.includes('high tom') || normalized.includes('tom high')) lane = DrumLane.Tom1;
		else if (normalized.includes('mid') || normalized.includes('medium')) lane = DrumLane.Tom2;
		else if (normalized.includes('very low') || normalized.includes('low floor')) lane = DrumLane.Tom4;
		else if (normalized.includes('low') || normalized.includes('floor')) lane = DrumLane.Tom3;
		else lane = DrumLane.Tom2;
	} else {
		return null;
	}

	return { lane, flags: withVelocityFlags(flags, velocity), warning };
}

/** alphaTab articulation ids that are not GM note numbers. */
export function mapDrumArticulationId(id: number, velocity: number): DrumMidiMapping | null {
	switch (id) {
		case 92:
			return { lane: DrumLane.HiHat, flags: withVelocityFlags(DrumEventFlag.HalfOpen, velocity) };
		default:
			return null;
	}
}

export function mapDrumMidiNote(midi: number, velocity: number): DrumMidiMapping | null {
	let lane: DrumLaneId;
	let flags = 0;

	switch (midi) {
		case 35:
		case 36:
			lane = DrumLane.BassDrum;
			break;
		case 37:
		case 38:
		case 40:
			lane = DrumLane.Snare;
			break;
		case 41:
		case 43:
			lane = DrumLane.Tom4;
			break;
		case 45:
			lane = DrumLane.Tom3;
			break;
		case 47:
			lane = DrumLane.Tom2;
			break;
		case 48:
		case 50:
			lane = DrumLane.Tom1;
			break;
		case 49:
			lane = DrumLane.Crash1;
			break;
		case 52:
		case 55:
		case 57:
			lane = DrumLane.Crash2;
			break;
		case 42:
		case 44:
		case 51:
		case 53:
		case 59:
			lane = DrumLane.HiHat;
			break;
		case 46:
			lane = DrumLane.HiHat;
			flags |= DrumEventFlag.Open;
			break;
		default:
			return null;
	}

	return { lane, flags: withVelocityFlags(flags, velocity), warning: warningForMidi(midi) };
}

function convertTick(tick: number, sourcePpq: number, targetPpq: number): number {
	return Math.max(0, Math.round((tick * targetPpq) / sourcePpq));
}

function normaliseTempos(tempos: DrumTempo[]): DrumTempo[] {
	const byTick = new Map<number, number>();
	for (const tempo of tempos) byTick.set(tempo.tick, tempo.bpm);

	const sorted = [...byTick.entries()]
		.sort(([left], [right]) => left - right)
		.map(([tick, bpm]) => ({ tick, bpm: Math.max(1, Math.min(1000, Math.round(bpm))) }));

	if (sorted.length === 0 || sorted[0].tick !== 0) sorted.unshift({ tick: 0, bpm: 120 });
	return sorted;
}

function normaliseMeters(meters: DrumMeter[]): DrumMeter[] {
	const byTick = new Map<number, DrumMeter>();
	for (const meter of meters) byTick.set(meter.tick, meter);

	const sorted = [...byTick.values()].sort((left, right) => left.tick - right.tick);
	if (sorted.length === 0 || sorted[0].tick !== 0) sorted.unshift({ tick: 0, numerator: 4, denominator: 4 });
	return sorted;
}

function computeBarCount(totalTick: number, ppq: number, meters: DrumMeter[]): number {
	if (meters.length === 0) return 1;

	let bars = 0;
	let segmentStart = 0;
	let meterIndex = 0;

	while (segmentStart < totalTick) {
		while (meterIndex + 1 < meters.length && meters[meterIndex + 1].tick <= segmentStart) meterIndex += 1;

		const meter = meters[meterIndex];
		const segmentEnd = meterIndex + 1 < meters.length ? meters[meterIndex + 1].tick : totalTick;
		if (segmentEnd <= segmentStart) break;

		const barTicks = Math.max(1, Math.round(meter.numerator * (4 * ppq) / meter.denominator));
		bars += Math.max(1, Math.ceil((segmentEnd - segmentStart) / barTicks));
		segmentStart = segmentEnd;
	}

	return Math.max(1, bars);
}

function truncateUtf8(value: string, maxBytes: number): string {
	if (!value) return '';
	if (utf8Encoder.encode(value).length <= maxBytes) return value;

	let result = '';
	for (const character of value) {
		if (utf8Encoder.encode(result + character).length > maxBytes) break;
		result += character;
	}
	return result.trimEnd();
}

export function buildDrumPatternFromRawMidi(
	raw: RawDrumMidi,
	targetPpq = DRUM_PATTERN_PPQ
): { ok: true; pattern: DrumPattern; warnings: string[]; unsupported: DrumUnsupportedNote[] } | { ok: false; error: string } {
	if (!Number.isFinite(raw.ppq) || raw.ppq <= 0) return { ok: false, error: 'The source has no usable timing resolution.' };

	const tempos = normaliseTempos(raw.tempos.map((tempo) => ({
		tick: convertTick(tempo.tick, raw.ppq, targetPpq),
		bpm: tempo.bpm
	})));

	const meters = normaliseMeters(raw.meters.map((meter) => ({
		tick: convertTick(meter.tick, raw.ppq, targetPpq),
		numerator: meter.numerator,
		denominator: meter.denominator
	})));

	const hits: DrumHit[] = [];
	const seen = new Set<string>();
	const warnings = new Set<string>();
	const unsupported = new Map<number, DrumUnsupportedNote>();

	for (const note of raw.notes) {
		const sourceName = raw.noteNames?.[note.midi];
		const mapping = mapDrumMidiNote(note.midi, note.velocity)
			?? mapDrumArticulationId(note.midi, note.velocity)
			?? (sourceName ? mapDrumArticulationName(sourceName, note.velocity) : null);
		if (!mapping) {
			const existing = unsupported.get(note.midi);
			if (existing) existing.count += 1;
			else unsupported.set(note.midi, {
				midi: note.midi,
				name: sourceName ?? GM_DRUM_NAMES[note.midi] ?? `MIDI note ${note.midi}`,
				count: 1
			});
			continue;
		}

		if (mapping.warning) warnings.add(mapping.warning);

		const hit: DrumHit = {
			tick: convertTick(note.tick, raw.ppq, targetPpq),
			lane: mapping.lane,
			velocity: Math.max(1, Math.min(127, Math.round(note.velocity))),
			flags: mapping.flags
		};
		const key = `${hit.tick}:${hit.lane}:${hit.velocity}:${hit.flags}`;
		if (seen.has(key)) continue;
		seen.add(key);
		hits.push(hit);
	}

	hits.sort((left, right) => left.tick - right.tick || left.lane - right.lane);

	const sectionsByTick = new Map<number, string>();
	for (const section of raw.sections ?? []) {
		const name = truncateUtf8(section.name.trim(), DRUM_PATTERN_MAX_SECTION_NAME_BYTES);
		if (!name) continue;
		sectionsByTick.set(convertTick(section.tick, raw.ppq, targetPpq), name);
	}
	const sections: DrumSection[] = [...sectionsByTick.entries()]
		.sort(([left], [right]) => left - right)
		.map(([tick, name]) => ({ tick, name }));
	if (sections.length > DRUM_PATTERN_MAX_SECTIONS) {
		sections.length = DRUM_PATTERN_MAX_SECTIONS;
		warnings.add(`Only the first ${DRUM_PATTERN_MAX_SECTIONS} section markers were imported.`);
	}

	const endTick = Math.max(
		convertTick(raw.endTick, raw.ppq, targetPpq),
		hits.length > 0 ? hits[hits.length - 1].tick : 0,
		sections.length > 0 ? sections[sections.length - 1].tick : 0,
		targetPpq * 4
	);
	const barCount = computeBarCount(endTick, targetPpq, meters);
	if (barCount > DRUM_PATTERN_MAX_BARS)
		return { ok: false, error: `The song is too long for a drum tab (${barCount} bars, limit ${DRUM_PATTERN_MAX_BARS}).` };

	if (hits.length === 0)
		return { ok: false, error: 'No drum hits were found in the selected track.' };

	return {
		ok: true,
		pattern: { ppq: targetPpq, barCount, tempos, meters, hits, sections },
		warnings: [...warnings],
		unsupported: [...unsupported.values()].sort((left, right) => right.count - left.count)
	};
}

interface MidiEventLike {
	type: number;
	tick: number;
	track: number;
	channel?: number;
	noteKey?: number;
	noteVelocity?: number;
	beatsPerMinute?: number;
	numerator?: number;
	denominatorIndex?: number;
}

export async function importDrumTabFile(file: File): Promise<DrumImportOutcome> {
	if (file.size === 0) return { ok: false, error: 'The file is empty.' };
	if (file.size > DRUM_IMPORT_MAX_BYTES)
		return {
			ok: false,
			error: `This source file is ${(file.size / (1024 * 1024)).toFixed(1)} MB; the local importer accepts up to ${DRUM_IMPORT_MAX_BYTES / (1024 * 1024)} MB. The source is not uploaded - only the compact drum pattern is stored.`
		};

	let bytes: Uint8Array;
	try {
		bytes = new Uint8Array(await file.arrayBuffer());
	} catch {
		return { ok: false, error: 'The file could not be read.' };
	}

	return importDrumTabBytes(bytes, file.name);
}

/**
 * Parse a Guitar Pro / MusicXML file in the browser. alphaTab is loaded on demand so the jam bundle
 * never pays for a notation renderer it does not use.
 */
export async function importDrumTabBytes(bytes: Uint8Array, sourceName: string): Promise<DrumImportOutcome> {
	let alphaTab: typeof import('@coderline/alphatab');
	try {
		alphaTab = await import('@coderline/alphatab');
	} catch {
		return { ok: false, error: 'The drum-tab importer could not be loaded.' };
	}

	let score: ReturnType<typeof alphaTab.importer.ScoreLoader.loadScoreFromBytes>;
	const settings = new alphaTab.Settings();
	try {
		score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes, settings);
		score.finish(settings);
	} catch (error) {
		return { ok: false, error: error instanceof Error ? `Could not read the score: ${error.message}` : 'Could not read the score.' };
	}

	const percussionTracks = score.tracks.filter(
		(track) => track.isPercussion || track.staves.some((staff) => staff.isPercussion)
	);
	if (percussionTracks.length === 0)
		return { ok: false, error: 'No percussion track was found in the file.' };

	let midiFile: InstanceType<typeof alphaTab.midi.MidiFile>;
	let barLookups: InstanceType<typeof alphaTab.midi.MasterBarTickLookup>[] = [];
	try {
		midiFile = new alphaTab.midi.MidiFile();
		const handler = new alphaTab.midi.AlphaSynthMidiFileHandler(midiFile, true);
		const generator = new alphaTab.midi.MidiFileGenerator(score, settings, handler);
		generator.generate();
		barLookups = generator.tickLookup?.masterBars ?? [];
	} catch (error) {
		return { ok: false, error: error instanceof Error ? `Could not convert the score: ${error.message}` : 'Could not convert the score.' };
	}

	const sourcePpq = midiFile.division || 960;
	const events = midiFile.events as unknown as MidiEventLike[];
	const endTick = events.reduce((maximum, event) => Math.max(maximum, event.tick), 0);

	const tempos: DrumMidiTempo[] = [];
	const meters: DrumMidiMeter[] = [];
	for (const event of events) {
		if (event.type === alphaTab.midi.MidiEventType.TempoChange && event.beatsPerMinute) {
			tempos.push({ tick: event.tick, bpm: event.beatsPerMinute });
		}
		if (event.type === alphaTab.midi.MidiEventType.TimeSignature && event.numerator && event.denominatorIndex !== undefined) {
			meters.push({
				tick: event.tick,
				numerator: event.numerator,
				denominator: 2 ** event.denominatorIndex
			});
		}
	}

	const sections: DrumMidiSection[] = [];
	if (barLookups.length > 0) {
		for (const lookup of barLookups) {
			const name = (lookup.masterBar.section?.text || lookup.masterBar.section?.marker || '').trim();
			if (!name || !Number.isFinite(lookup.start)) continue;
			sections.push({ tick: lookup.start, name });
		}
	} else {
		const scorePpq = 960;
		for (const masterBar of score.masterBars) {
			const name = (masterBar.section?.text || masterBar.section?.marker || '').trim();
			if (!name || !Number.isFinite(masterBar.start)) continue;
			sections.push({ tick: Math.round(masterBar.start * sourcePpq / scorePpq), name });
		}
	}

	const tracks: DrumSourceTrack[] = [];
	for (const track of percussionTracks) {
		let noteEvents = events.filter(
			(event) => event.type === alphaTab.midi.MidiEventType.NoteOn
				&& event.track === track.index
				&& (event.noteVelocity ?? 0) > 0
		);
		// Some importers flatten everything into one MIDI track; GM percussion still uses channel 9.
		if (noteEvents.length === 0 && percussionTracks.length === 1) {
			noteEvents = events.filter(
				(event) => event.type === alphaTab.midi.MidiEventType.NoteOn
					&& event.channel === 9
					&& (event.noteVelocity ?? 0) > 0
			);
		}

		const noteNames: Record<number, string> = {};
		for (const articulation of track.percussionArticulations) {
			if (!articulation?.name) continue;
			if (Number.isFinite(articulation.outputMidiNumber) && noteNames[articulation.outputMidiNumber] === undefined)
				noteNames[articulation.outputMidiNumber] = articulation.name;
		}
		for (const articulation of track.percussionArticulations) {
			if (!articulation?.name) continue;
			if (Number.isFinite(articulation.id) && noteNames[articulation.id] === undefined)
				noteNames[articulation.id] = articulation.name;
		}

		const built = buildDrumPatternFromRawMidi({
			ppq: sourcePpq,
			endTick,
			tempos,
			meters,
			sections,
			noteNames,
			notes: noteEvents.map((event) => ({
				tick: event.tick,
				midi: event.noteKey ?? 0,
				velocity: event.noteVelocity ?? 1
			}))
		});

		if (!built.ok) {
			if (percussionTracks.length === 1) return built;
			continue;
		}

		tracks.push({
			index: track.index,
			name: track.name || `Percussion ${track.index + 1}`,
			pattern: built.pattern,
			warnings: built.warnings,
			unsupported: built.unsupported
		});
	}

	if (tracks.length === 0)
		return { ok: false, error: 'The percussion track has no importable drum hits.' };

	const extension = sourceName.includes('.') ? sourceName.split('.').pop()!.toLowerCase() : '';
	return { ok: true, value: { sourceName, sourceExtension: extension, tracks } };
}

