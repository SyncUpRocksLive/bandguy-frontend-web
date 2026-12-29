import { beforeEach, expect, test } from 'vitest';
import { TrackType, type Track } from '@shared/services/syncuprocks/musician/Types';
import { monitorSelection } from '../../apps/mixingroom/src/Stores/MonitorSelection.svelte';

function track(id: number, format: string): Track {
	return {
		id,
		songId: 1,
		name: `Track ${id}`,
		type: TrackType.Player,
		format,
		createdAtMsUtc: 0
	};
}

beforeEach(() => monitorSelection.reset());

test('defaults unmute every monitorable track in list order', () => {
	const cue = track(3, 'MarkerCue');
	const lyric = track(2, 'Lyric');
	const audio = track(1, 'Audio');

	monitorSelection.ensureDefaults([lyric, cue, audio]);

	expect(monitorSelection.pinnedIds).toEqual([lyric.id, cue.id, audio.id]);
});

test('static text and tab tracks join the monitor set', () => {
	const text = track(1, 'Text');
	const tab = track(2, 'Tab');
	const lyric = track(3, 'Lyric');

	monitorSelection.ensureDefaults([text, tab, lyric]);

	expect(monitorSelection.pinnedIds).toEqual([text.id, tab.id, lyric.id]);
});

test('defaults are applied once, so a user mute is not undone', () => {
	const lyric = track(2, 'Lyric');
	monitorSelection.ensureDefaults([lyric]);
	monitorSelection.unpin(lyric.id);

	monitorSelection.ensureDefaults([lyric]);

	expect(monitorSelection.isPinned(lyric.id)).toBe(false);
});

test('global cue tracks stay out of the monitor set', () => {
	const globalCue: Track = { ...track(1, 'MarkerCue'), type: TrackType.Global };
	const lyric = track(2, 'Lyric');

	monitorSelection.ensureDefaults([globalCue, lyric]);

	expect(monitorSelection.pinnedIds).toEqual([lyric.id]);
});

test('a track is unmuted once when it first appears', () => {
	const first = track(1, 'Audio');
	monitorSelection.ensureDefaults([first]);
	monitorSelection.unpin(first.id);

	const second = track(2, 'Lyric');
	monitorSelection.ensureDefaults([first, second]);

	expect(monitorSelection.pinnedIds).toEqual([second.id]);
});

test('toggle mutes and unmutes a track without changing order', () => {
	const first = track(1, 'Audio');
	const second = track(2, 'Lyric');

	monitorSelection.pin(first.id);
	monitorSelection.pin(second.id);
	monitorSelection.toggle(first.id);

	expect(monitorSelection.pinnedIds).toEqual([second.id]);

	monitorSelection.toggle(first.id);

	expect(monitorSelection.pinnedIds).toEqual([second.id, first.id]);
});
