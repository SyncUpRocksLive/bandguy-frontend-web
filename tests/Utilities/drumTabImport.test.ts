import { describe, expect, it } from 'vitest';
import {
	DRUM_PATTERN_PPQ,
	DrumEventFlag,
	DrumLane
} from '@shared/parsers/tracks/DrumTabPattern';
import {
	DRUM_IMPORT_CANCELLED,
	importDrumTabFileCancellable
} from '@mixingroom/Importers/drumTab/DrumTabImportClient';
import {
	buildDrumPatternFromRawMidi,
	importDrumTabBytes,
	mapDrumArticulationName,
	mapDrumMidiNote
} from '@mixingroom/Importers/drumTab/DrumTabImport';

const percussionMusicXml = `<?xml version="1.0"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0">
  <part-list>
    <score-part id="P1">
      <part-name>Drumset</part-name>
      <score-instrument id="P1-I1"><instrument-name>Snare Drum</instrument-name></score-instrument>
      <midi-instrument id="P1-I1">
        <midi-channel>10</midi-channel>
        <midi-program>1</midi-program>
        <midi-unpitched>39</midi-unpitched>
      </midi-instrument>
    </score-part>
  </part-list>
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>4</divisions>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <clef><sign>percussion</sign><line>2</line></clef>
      </attributes>
      <direction><direction-type><rehearsal>Intro</rehearsal></direction-type></direction>
      <note>
        <unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>
        <duration>16</duration>
        <instrument id="P1-I1"/>
        <type>whole</type>
      </note>
    </measure>
    <measure number="2">
      <direction><direction-type><rehearsal>Verse 3</rehearsal></direction-type></direction>
      <note>
        <unpitched><display-step>C</display-step><display-octave>5</display-octave></unpitched>
        <duration>16</duration>
        <instrument id="P1-I1"/>
        <type>whole</type>
      </note>
    </measure>
  </part>
</score-partwise>`;

describe('drum MIDI mapping', () => {
	it('maps the common GM kit notes to the nine lanes', () => {
		expect(mapDrumMidiNote(36, 100)?.lane).toBe(DrumLane.BassDrum);
		expect(mapDrumMidiNote(38, 100)?.lane).toBe(DrumLane.Snare);
		expect(mapDrumMidiNote(42, 100)?.lane).toBe(DrumLane.HiHat);
		expect(mapDrumMidiNote(46, 100)?.lane).toBe(DrumLane.HiHat);
		expect(mapDrumMidiNote(49, 100)?.lane).toBe(DrumLane.Crash1);
		expect(mapDrumMidiNote(57, 100)?.lane).toBe(DrumLane.Crash2);
		expect(mapDrumMidiNote(50, 100)?.lane).toBe(DrumLane.Tom1);
		expect(mapDrumMidiNote(45, 100)?.lane).toBe(DrumLane.Tom3);
	});

	it('sets open, accent and ghost flags', () => {
		expect(mapDrumMidiNote(46, 80)?.flags).toBe(DrumEventFlag.Open);
		expect(mapDrumMidiNote(38, 120)?.flags).toBe(DrumEventFlag.Accent);
		expect(mapDrumMidiNote(38, 40)?.flags).toBe(DrumEventFlag.Ghost);
	});

	it('reports a ride cymbal rather than dropping it', () => {
		const mapping = mapDrumMidiNote(51, 100);

		expect(mapping?.lane).toBe(DrumLane.HiHat);
		expect(mapping?.warning).toContain('Ride');
	});

	it('returns null for percussion the MVP format cannot show', () => {
		expect(mapDrumMidiNote(56, 100)).toBeNull();
	});

	it('maps a named half-open hi-hat that uses a non-GM MIDI key', () => {
		const mapping = mapDrumArticulationName('Hi-Hat (half)', 100);

		expect(mapping?.lane).toBe(DrumLane.HiHat);
		expect(mapping?.flags).toBe(DrumEventFlag.HalfOpen);
	});

	it('maps generic alphaTab percussion ids by number', () => {
		const mapping = mapDrumArticulationName('Percussion 92', 100);

		expect(mapping?.lane).toBe(DrumLane.HiHat);
		expect(mapping?.flags).toBe(DrumEventFlag.HalfOpen);
	});

	it('maps alphaTab articulation id 92 even when the name is generic', () => {
		const result = buildDrumPatternFromRawMidi({
			ppq: 960,
			endTick: 7680,
			tempos: [],
			meters: [],
			noteNames: { 92: 'Percussion' },
			notes: [{ tick: 0, midi: 92, velocity: 100 }]
		});

		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.pattern.hits[0]).toMatchObject({
			lane: DrumLane.HiHat,
			flags: DrumEventFlag.HalfOpen
		});
		expect(result.unsupported).toEqual([]);
	});

	it('uses the source articulation name when the MIDI key is not GM', () => {
		const result = buildDrumPatternFromRawMidi({
			ppq: 960,
			endTick: 7680,
			tempos: [],
			meters: [],
			noteNames: { 92: 'Hi-Hat (half)' },
			notes: [{ tick: 0, midi: 92, velocity: 100 }]
		});

		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.pattern.hits[0]).toMatchObject({
			lane: DrumLane.HiHat,
			flags: DrumEventFlag.HalfOpen
		});
		expect(result.unsupported).toEqual([]);
	});

	it('maps a generic percussion id instead of reporting it as unsupported', () => {
		const result = buildDrumPatternFromRawMidi({
			ppq: 960,
			endTick: 7680,
			tempos: [],
			meters: [],
			noteNames: { 92: 'Percussion 92' },
			notes: [{ tick: 0, midi: 92, velocity: 100 }]
		});

		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.pattern.hits[0]).toMatchObject({
			lane: DrumLane.HiHat,
			flags: DrumEventFlag.HalfOpen
		});
		expect(result.unsupported).toEqual([]);
	});
});

describe('raw MIDI to drum pattern', () => {
	it('builds a pattern with tempo, meter and ordered hits', () => {
		const result = buildDrumPatternFromRawMidi({
			ppq: 960,
			endTick: 7680,
			tempos: [{ tick: 0, bpm: 100 }, { tick: 1920, bpm: 140 }],
			meters: [{ tick: 0, numerator: 4, denominator: 4 }],
			notes: [
				{ tick: 960, midi: 38, velocity: 40 },
				{ tick: 0, midi: 36, velocity: 120 },
				{ tick: 0, midi: 42, velocity: 80 },
				{ tick: 0, midi: 56, velocity: 80 }
			]
		});

		expect(result.ok).toBe(true);
		if (!result.ok) return;

		expect(result.pattern.ppq).toBe(DRUM_PATTERN_PPQ);
		expect(result.pattern.barCount).toBe(2);
		expect(result.pattern.hits.map((hit) => hit.tick)).toEqual([0, 0, 480]);
		expect(result.pattern.tempos.map((tempo) => tempo.tick)).toEqual([0, 960]);
		expect(result.unsupported).toEqual([{ midi: 56, name: 'Cowbell', count: 1 }]);
		expect(result.pattern.hits.find((hit) => hit.lane === DrumLane.Snare)?.flags)
			.toBe(DrumEventFlag.Ghost);
	});

	it('rejects a track with no importable hits', () => {
		const result = buildDrumPatternFromRawMidi({
			ppq: 960,
			endTick: 7680,
			tempos: [],
			meters: [],
			notes: [{ tick: 0, midi: 56, velocity: 100 }]
		});

		expect(result.ok).toBe(false);
	});
});

describe('alphaTab import', () => {
	it('imports a synthetic MusicXML percussion part', async () => {
		const result = await importDrumTabBytes(new TextEncoder().encode(percussionMusicXml), 'test.musicxml');

		expect(result.ok).toBe(true);
		if (!result.ok) return;

		expect(result.value.tracks).toHaveLength(1);
		expect(result.value.sourceExtension).toBe('musicxml');
		expect(result.value.tracks[0].name).toBe('Drumset');
		expect(result.value.tracks[0].pattern.barCount).toBe(2);
		expect(result.value.tracks[0].pattern.hits).toHaveLength(2);
		expect(result.value.tracks[0].pattern.hits[0].lane).toBe(DrumLane.Snare);
		expect(result.value.tracks[0].pattern.meters[0]).toEqual({ tick: 0, numerator: 4, denominator: 4 });
		expect(result.value.tracks[0].pattern.sections).toEqual([
			{ tick: 0, name: 'Intro' },
			{ tick: 1920, name: 'Verse 3' }
		]);
	});

	it('rejects a file with no percussion track', async () => {
		const xml = percussionMusicXml
			.replace('<part-name>Drumset</part-name>', '<part-name>Guitar</part-name>')
			.replace('<midi-channel>10</midi-channel>', '<midi-channel>1</midi-channel>')
			.replace('<midi-unpitched>39</midi-unpitched>', '')
			.replace(/<clef><sign>percussion<\/sign><line>2<\/line><\/clef>/, '<clef><sign>G</sign><line>2</line></clef>')
			.replace(/<unpitched><display-step>C<\/display-step><display-octave>5<\/display-octave><\/unpitched>/g, '<pitch><step>E</step><octave>2</octave></pitch>');
		const result = await importDrumTabBytes(new TextEncoder().encode(xml), 'guitar.musicxml');

		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error).toContain('No percussion track');
	});
});

describe('cancellable drum import', () => {
	it('reports cancellation before any work starts', async () => {
		const controller = new AbortController();
		controller.abort();

		const result = await importDrumTabFileCancellable(
			new File([new Uint8Array([1, 2, 3])], 'Drums.gp5'),
			controller.signal
		);

		expect(result.outcome).toEqual({ ok: false, error: DRUM_IMPORT_CANCELLED });
	});

	it('rejects an empty file without touching a worker', async () => {
		const result = await importDrumTabFileCancellable(new File([], 'empty.gp5'));
		expect(result).toEqual({ outcome: { ok: false, error: 'The file is empty.' }, usedWorker: true });
	});
});

describe('main-thread fallback reporting', () => {
	it('reports the fallback when no worker can be created', async () => {
		const fallbackCalls: string[] = [];
		// In this environment `Worker` is undefined, which is the no-worker host path.
		const result = await importDrumTabFileCancellable(
			new File([new Uint8Array([1, 2, 3])], 'Drums.gp5'),
			undefined,
			undefined,
			() => fallbackCalls.push('fallback')
		);

		expect(fallbackCalls).toEqual(['fallback']);
		expect(result.usedWorker).toBe(false);
		expect(result.outcome.ok).toBe(false);
	});
});
