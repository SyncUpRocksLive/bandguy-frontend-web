<script lang="ts">
	import type { ChordEvent, Line, Lyric, Word } from '@shared/parsers/lyrics/Lyrics';
	import { formatPosition } from '@shared/display/CueTime';
	import { songPlayback } from '@/Stores/SongPlayback.svelte';
	import {
		deleteLine,
		insertChord,
		insertLine,
		isValidChord,
		moveLine,
		nextChordTime,
		removeChord,
		setChordAtTime,
		setLineText,
		setLineTime,
		setWordTime,
		shiftTimingsFromLine
	} from '@shared/parsers/lyrics/LyricEdit';
	import { toast } from '@shared/ui/stores/Toasts.svelte';
	import CueTimeEditor from '../CueTimeEditor.svelte';

	interface Props {
		lyric: Lyric;
		positionMs: number;
		durationMs: number;
		onchange: (lyric: Lyric) => void;
	}

	let { lyric, positionMs, durationMs, onchange }: Props = $props();

	let selectedLine = $state(0);
	let selectedWord = $state<number | null>(null);
	let editingLine = $state<number | null>(null);
	let editText = $state('');
	let editingChordKey = $state<string | null>(null);
	let chordDraft = $state('');
	let blockChordError = $state<string | null>(null);
	let shiftOpen = $state(false);
	let shiftMode = $state<'absolute' | 'delta'>('absolute');
	let shiftStartMs = $state(0);
	let shiftDeltaMs = $state(0);
	let shiftSign = $state<-1 | 1>(1);
	let dragIndex = $state<number | null>(null);
	let dragOverIndex = $state<number | null>(null);
	let listEl = $state<HTMLDivElement | null>(null);

	const songEnd = $derived(durationMs > 0 ? durationMs : undefined);
	const selectedLineTime = $derived(lyric.lines[selectedLine]?.time ?? 0);
	const shiftMax = Number.MAX_SAFE_INTEGER;
	const requestedShift = $derived(
		shiftMode === 'absolute' ? shiftStartMs - selectedLineTime : shiftSign * shiftDeltaMs
	);

	const activeLine = $derived.by(() => {
		let index = -1;
		for (let i = 0; i < lyric.lines.length; i += 1) {
			if (lyric.lines[i].time <= positionMs) index = i;
			else break;
		}
		return index;
	});

	$effect(() => {
		if (selectedLine >= lyric.lines.length) selectedLine = Math.max(0, lyric.lines.length - 1);
		const words = lyric.lines[selectedLine]?.words ?? [];
		if (selectedWord !== null && selectedWord >= words.length) selectedWord = null;
	});

	interface BlockChord {
		chord: ChordEvent;
		index: number;
	}

	interface EditorBlock {
		time: number;
		wordIndex: number | null;
		text: string;
		chords: BlockChord[];
	}

	const CHORD_ERROR = 'Use a chord name such as C, Am, F#m7 or G/B.';

	function apply(next: Lyric) {
		editingChordKey = null;
		blockChordError = null;
		onchange(next);
	}

	function blocksForLine(line: Line): EditorBlock[] {
		const blocks = (line.words ?? []).map((word, wordIndex): EditorBlock => ({
			time: word.time,
			wordIndex,
			text: word.text,
			chords: []
		}));

		const wordBlockAt = new Map<number, EditorBlock>();
		for (const block of blocks) {
			if (!wordBlockAt.has(block.time)) wordBlockAt.set(block.time, block);
		}

		const chordBlocks = new Map<number, EditorBlock>();
		(line.chords ?? []).forEach((chord, index) => {
			const wordBlock = wordBlockAt.get(chord.time);
			if (wordBlock) {
				wordBlock.chords.push({ chord, index });
				return;
			}

			let block = chordBlocks.get(chord.time);
			if (!block) {
				block = { time: chord.time, wordIndex: null, text: '', chords: [] };
				chordBlocks.set(chord.time, block);
				blocks.push(block);
			}
			block.chords.push({ chord, index });
		});

		return blocks.sort((left, right) => left.time - right.time);
	}

	function blockKey(lineIndex: number, block: EditorBlock): string {
		return `${lineIndex}:${block.wordIndex !== null ? `w${block.wordIndex}` : `c${block.time}`}`;
	}

	function startChordEdit(lineIndex: number, block: EditorBlock) {
		selectedLine = lineIndex;
		selectedWord = block.wordIndex;
		editingChordKey = blockKey(lineIndex, block);
		chordDraft = block.chords[0]?.chord.chord ?? '';
		blockChordError = null;
	}

	function cancelChordEdit() {
		editingChordKey = null;
		chordDraft = '';
		blockChordError = null;
	}

	function commitChordEdit(lineIndex: number, block: EditorBlock) {
		const chord = chordDraft.trim();
		if (!isValidChord(chord)) {
			blockChordError = CHORD_ERROR;
			return;
		}

		apply(setChordAtTime(lyric, lineIndex, block.time, chord, songEnd));
	}

	function removeBlockChord(lineIndex: number, chordIndex: number) {
		apply(removeChord(lyric, lineIndex, chordIndex, songEnd));
	}

	function selectWord(lineIndex: number, wordIndex: number) {
		selectedLine = lineIndex;
		selectedWord = wordIndex;
	}

	function stampLine() {
		const line = lyric.lines[selectedLine];
		if (line) apply(setLineTime(lyric, selectedLine, positionMs, songEnd));
	}

	function stampWord() {
		if (selectedWord === null) return;
		apply(setWordTime(lyric, selectedLine, selectedWord, positionMs, songEnd));
	}

	function nudge(amount: number) {
		if (selectedWord !== null) {
			const word = lyric.lines[selectedLine]?.words?.[selectedWord];
			if (word) apply(setWordTime(lyric, selectedLine, selectedWord, word.time + amount, songEnd));
			return;
		}

		const line = lyric.lines[selectedLine];
		if (line) apply(setLineTime(lyric, selectedLine, line.time + amount, songEnd));
	}

	function insertChordForLine(lineIndex: number) {
		const line = lyric.lines[lineIndex];
		if (!line) return;

		const chord = line.chords?.[line.chords.length - 1]?.chord ?? 'C';
		const requested = nextChordTime(line);
		const time = Math.min(Math.round(requested), line.time + Math.max(line.duration, 1));
		const next = insertChord(lyric, lineIndex, requested, chord, songEnd);
		const wordIndex = next.lines[lineIndex].words?.findIndex((word) => word.time === time) ?? -1;

		apply(next);
		selectedLine = lineIndex;
		selectedWord = wordIndex >= 0 ? wordIndex : null;
		editingChordKey = `${lineIndex}:${wordIndex >= 0 ? `w${wordIndex}` : `c${time}`}`;
		chordDraft = chord;
		blockChordError = null;
	}

	function addLine() {
		const index = lyric.lines.length === 0 ? 0 : selectedLine + 1;
		apply(insertLine(lyric, index, 'line', songEnd));
		selectedLine = index;
		selectedWord = null;
		editingLine = index;
		editText = 'line';
	}

	function signedTime(ms: number): string {
		return `${ms < 0 ? '−' : '+'}${formatPosition(Math.abs(ms))}`;
	}

	function openShift() {
		shiftOpen = true;
		shiftMode = 'absolute';
		shiftStartMs = Number.isFinite(positionMs) ? Math.max(0, Math.round(positionMs)) : 0;
		shiftDeltaMs = 0;
		shiftSign = 1;
	}

	function applyShift() {
		if (lyric.lines.length === 0 || requestedShift === 0) {
			shiftOpen = false;
			return;
		}

		const next = shiftTimingsFromLine(lyric, selectedLine, requestedShift, songEnd);
		const applied = (next.lines[selectedLine]?.time ?? selectedLineTime) - selectedLineTime;
		apply(next);
		shiftOpen = false;

		if (applied !== requestedShift) {
			toast.warning(`Shift limited to ${signedTime(applied)}`, 'Timings cannot move before 0:00.');
		}
	}

	function removeLineAt(index: number) {
		const next = deleteLine(lyric, index, songEnd);
		apply(next);
		selectedLine = Math.min(index, Math.max(0, next.lines.length - 1));
		selectedWord = null;
		if (editingLine === index) editingLine = null;
	}

	function startEdit(index: number) {
		selectedLine = index;
		selectedWord = null;
		editingLine = index;
		editText = lyric.lines[index]?.text ?? '';
	}

	function commitEdit() {
		if (editingLine === null) return;
		apply(setLineText(lyric, editingLine, editText, songEnd));
		editingLine = null;
	}

	function cancelEdit() {
		editingLine = null;
	}

	function handleDragStart(event: DragEvent, index: number) {
		dragIndex = index;
		if (event.dataTransfer) {
			event.dataTransfer.effectAllowed = 'move';
			event.dataTransfer.setData('text/plain', String(index));
		}
	}

	function handleDragOver(event: DragEvent, index: number) {
		event.preventDefault();
		dragOverIndex = index;
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
	}

	function handleDrop(event: DragEvent, index: number) {
		event.preventDefault();
		const from = dragIndex ?? Number(event.dataTransfer?.getData('text/plain'));
		if (Number.isInteger(from)) apply(moveLine(lyric, from, index, songEnd));
		dragIndex = null;
		dragOverIndex = null;
	}

	function handleDragEnd() {
		dragIndex = null;
		dragOverIndex = null;
	}

	function isWordActive(lineIndex: number, word: Word) {
		return lineIndex === activeLine && positionMs >= word.time && positionMs < word.time + word.duration;
	}

	function isChordActive(lineIndex: number, line: Line, chord: ChordEvent, chordIndex: number) {
		if (lineIndex !== activeLine) return false;
		const nextTime = line.chords?.[chordIndex + 1]?.time ?? line.time + line.duration;
		return positionMs >= chord.time && positionMs < nextTime;
	}

	function isBlockChordActive(lineIndex: number, line: Line, block: EditorBlock): boolean {
		return block.chords.some(({ chord, index }) => isChordActive(lineIndex, line, chord, index));
	}

	function isBlockWordActive(lineIndex: number, line: Line, block: EditorBlock): boolean {
		const word = block.wordIndex !== null ? line.words?.[block.wordIndex] : undefined;
		return word ? isWordActive(lineIndex, word) : false;
	}

	function focusAndSelect(node: HTMLInputElement | HTMLTextAreaElement) {
		node.focus();
		node.select();
	}

	function isTextInput(target: EventTarget | null): boolean {
		const element = target as HTMLElement | null;
		return !!element?.closest('input, textarea, select');
	}

	function handleKeydown(event: KeyboardEvent) {
		if (isTextInput(event.target)) return;

		if (event.code === 'Space') {
			event.preventDefault();
			songPlayback.toggle();
			return;
		}

		if (event.key.toLowerCase() === 's') {
			event.preventDefault();
			if (selectedWord !== null) stampWord();
			else stampLine();
			return;
		}

		if (event.key === '[' || event.key === ']') {
			event.preventDefault();
			const step = event.shiftKey ? 100 : 10;
			nudge(event.key === '[' ? -step : step);
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="rich-lyric">
	<div class="rich-toolbar">
		<span class="position">{formatPosition(positionMs)}</span>
		<span class="selection">
			Line {Math.min(selectedLine + 1, Math.max(lyric.lines.length, 1))}
			{#if selectedWord !== null} / word {selectedWord + 1}{/if}
		</span>

		<div class="tool-group">
			<button class="btn" onclick={stampLine} disabled={lyric.lines.length === 0}>Set line</button>
			<button class="btn" onclick={stampWord} disabled={selectedWord === null}>Set word</button>
		</div>

		<div class="tool-group" role="group" aria-label="Nudge selected time">
			<button class="btn" onclick={() => nudge(-100)} title="Nudge 100 ms earlier">-100</button>
			<button class="btn" onclick={() => nudge(-10)} title="Nudge 10 ms earlier">-10</button>
			<button class="btn" onclick={() => nudge(10)} title="Nudge 10 ms later">+10</button>
			<button class="btn" onclick={() => nudge(100)} title="Nudge 100 ms later">+100</button>
		</div>


		<button class="btn btn-accent" onclick={addLine}>Insert line</button>
		<button
			class="btn"
			onclick={openShift}
			disabled={lyric.lines.length === 0}
			aria-expanded={shiftOpen}
			aria-controls="shift-panel"
			title="Move the selected line and all lines below"
		>Shift lines…</button>
	</div>

	{#if shiftOpen}
		<div class="shift-panel" id="shift-panel" role="group" aria-label="Shift selected line and below">
			<div class="shift-modes">
				<label>
					<input type="radio" bind:group={shiftMode} value="absolute" />
					Shift line to absolute time
				</label>
				<label>
					<input type="radio" bind:group={shiftMode} value="delta" />
					Shift line and below by
				</label>
			</div>

			{#if shiftMode === 'absolute'}
				<span class="shift-target-label">Target</span>
				<CueTimeEditor
					timeMs={shiftStartMs}
					maxMs={shiftMax}
					label="Selected line start"
					onchange={(timeMs) => (shiftStartMs = timeMs)}
				/>
			{:else}
				<select
					value={String(shiftSign)}
					onchange={(event) => (shiftSign = event.currentTarget.value === '-1' ? -1 : 1)}
					aria-label="Shift direction"
				>
					<option value="1">+ later</option>
					<option value="-1">− earlier</option>
				</select>
				<CueTimeEditor
					timeMs={shiftDeltaMs}
					maxMs={shiftMax}
					label="Shift amount"
					onchange={(timeMs) => (shiftDeltaMs = timeMs)}
				/>
			{/if}

			<span class="shift-preview">Moves line {selectedLine + 1} and below by {signedTime(requestedShift)}.</span>
			<button class="btn btn-accent" onclick={applyShift}>Apply</button>
			<button class="btn" onclick={() => (shiftOpen = false)}>Cancel</button>
			<p class="shift-note">Line {selectedLine + 1} starts at {formatPosition(selectedLineTime)}. Applies to this line and all below. {#if shiftMode === 'absolute'}Target is pre-filled from the playhead; type the absolute start you want.{/if}</p>
		</div>
	{/if}

	{#if lyric.lines.length === 0}
		<p class="empty">No lyric lines yet. Insert a line to start.</p>
	{:else}
		<div class="line-list" bind:this={listEl} role="list">
			{#each lyric.lines as line, lineIndex (lineIndex)}
				<div
					class="line-row {lineIndex === activeLine ? 'active' : ''} {lineIndex === selectedLine ? 'selected' : ''} {dragOverIndex === lineIndex ? 'drag-over' : ''}"
					data-line-index={lineIndex}
					role="listitem"
					ondragover={(event) => handleDragOver(event, lineIndex)}
					ondrop={(event) => handleDrop(event, lineIndex)}
				>
					<button
						type="button"
						class="line-grip"
						draggable="true"
						title="Drag to reorder"
						aria-label={`Drag line ${lineIndex + 1} to reorder`}
						ondragstart={(event) => handleDragStart(event, lineIndex)}
						ondragend={handleDragEnd}
					>
						⋮⋮
					</button>

					<div class="line-main">
						<div class="line-head">
							<button
								type="button"
								class="line-number"
								title="Select this line"
								onclick={() => { selectedLine = lineIndex; selectedWord = null; }}
							>{lineIndex + 1}</button>
							<CueTimeEditor
								timeMs={line.time}
								maxMs={shiftMax}
								label={`Line ${lineIndex + 1}`}
								onchange={(timeMs) => {
									selectedLine = lineIndex;
									apply(setLineTime(lyric, lineIndex, timeMs, songEnd));
								}}
							/>

							<div class="line-actions">
								<button class="btn small" onclick={(event) => { event.stopPropagation(); selectedLine = lineIndex; stampLine(); }}>Set</button>
								<button class="btn small" onclick={(event) => { event.stopPropagation(); startEdit(lineIndex); }}>Edit</button>
								<button class="btn small" onclick={(event) => { event.stopPropagation(); insertChordForLine(lineIndex); }} title="Add a chord 500 ms after the last word or chord">Insert Chord</button>
								<button class="btn small danger" onclick={(event) => { event.stopPropagation(); removeLineAt(lineIndex); }}>Delete</button>
							</div>
						</div>

						{#if editingLine === lineIndex}
							<div class="text-edit">
								<textarea
									bind:value={editText}
									{@attach focusAndSelect}
									aria-label={`Text for line ${lineIndex + 1}`}
									rows="2"
									onkeydown={(event) => {
										if (event.key === 'Escape') {
											event.preventDefault();
											cancelEdit();
											return;
										}
										if (event.key === 'Enter') {
											event.preventDefault();
											commitEdit();
										}
									}}
								></textarea>
								<div class="text-actions">
									<button class="btn small btn-accent" onclick={commitEdit}>Save text</button>
									<button class="btn small" onclick={cancelEdit}>Cancel</button>
								</div>
							</div>
						{:else}
							<button class="line-text" onclick={(event) => { event.stopPropagation(); startEdit(lineIndex); }} title="Edit this line's text">
								{line.text || '(instrumental)'}
							</button>
						{/if}

						{#if line.words?.length || line.chords?.length}
							<div class="word-row" aria-label="Words and chords for this line">
								{#each blocksForLine(line) as block (block.wordIndex !== null ? `w${block.wordIndex}` : `c${block.time}`)}
									<div class="word-block {block.wordIndex === null ? 'chord-only' : ''}">
										<div class="block-chords">
											{#if editingChordKey === blockKey(lineIndex, block)}
												<input
													class="block-chord-input"
													bind:value={chordDraft}
													{@attach focusAndSelect}
													maxlength="24"
													aria-label={`Chord at ${formatPosition(block.time)}`}
													oninput={() => (blockChordError = null)}
													onkeydown={(event) => {
														if (event.key === 'Enter') {
															event.preventDefault();
															commitChordEdit(lineIndex, block);
														}
														if (event.key === 'Escape') {
															event.preventDefault();
															cancelChordEdit();
														}
													}}
												/>
												<button class="btn tiny" onclick={() => commitChordEdit(lineIndex, block)}>Save</button>
												<button class="btn tiny" onclick={cancelChordEdit}>Cancel</button>
											{:else}
												{#each block.chords as item (item.index)}
													<button
														class="block-chord {isBlockChordActive(lineIndex, line, block) ? 'active' : ''}"
														title="Edit this chord"
														onclick={(event) => { event.stopPropagation(); startChordEdit(lineIndex, block); }}
													>{item.chord.chord}</button>
													<button
														class="chip-remove"
														aria-label={`Remove chord ${item.chord.chord}`}
														onclick={(event) => { event.stopPropagation(); removeBlockChord(lineIndex, item.index); }}
													>×</button>
												{/each}
												{#if block.wordIndex !== null && block.chords.length === 0}
													<button
														class="block-chord add"
														title="Add a chord to this word block"
														onclick={(event) => { event.stopPropagation(); startChordEdit(lineIndex, block); }}
													>+ chord</button>
												{/if}
											{/if}
											{#if blockChordError && editingChordKey === blockKey(lineIndex, block)}
												<span class="error block-error">{blockChordError}</span>
											{/if}
										</div>

										{#if block.wordIndex !== null}
											<button
												class="word-chip {isBlockWordActive(lineIndex, line, block) ? 'active' : ''} {selectedLine === lineIndex && selectedWord === block.wordIndex ? 'selected' : ''}"
												onclick={(event) => { event.stopPropagation(); if (block.wordIndex !== null) selectWord(lineIndex, block.wordIndex); }}
												title="Select this word, then use Set word or nudge"
											>
												<span class="word-text">{block.text.trim() || '·'}</span>
												<span class="chip-time">{formatPosition(block.time)}</span>
											</button>
										{:else}
											<span class="block-time">{formatPosition(block.time)}</span>
										{/if}
									</div>
								{/each}
							</div>
						{:else if line.text}
							<p class="no-words">Line timing only. Edit the text or add word timing.</p>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	{/if}

	<p class="keyboard-hint">
		Space play/pause · S stamp selected line/word · [ ] nudge 10 ms · Shift+[ ] nudge 100 ms
	</p>
</div>

<style>
	.rich-lyric {
		display: flex;
		flex-direction: column;
		min-height: 0;
		height: 100%;
		color: var(--ed-text);
	}

	.rich-toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px 10px;
		padding: 8px 10px;
		border-bottom: 1px solid var(--ed-border);
		background: var(--ed-bg-alt);
		font-size: 12px;
	}

	.position {
		font-variant-numeric: tabular-nums;
		font-weight: 600;
		color: var(--ed-accent);
	}

	.shift-panel {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
		padding: 8px 10px;
		border-bottom: 1px solid var(--ed-border);
		background: color-mix(in srgb, var(--ed-accent) 5%, var(--ed-bg-alt));
		font-size: 12px;
	}

	.shift-modes {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}

	.shift-modes label {
		display: flex;
		align-items: center;
		gap: 4px;
		cursor: pointer;
	}

	.shift-panel select {
		padding: 4px 6px;
		border: 1px solid var(--ed-border);
		border-radius: 3px;
		background: var(--ed-bg);
		color: var(--ed-text);
		font: inherit;
		font-size: 12px;
	}

	.shift-target-label {
		color: var(--ed-text-muted);
	}

	.shift-preview {
		color: var(--ed-text-muted);
	}

	.shift-note {
		flex-basis: 100%;
		margin: 0;
		color: var(--ed-text-faint);
		font-size: 11px;
	}

	.selection {
		color: var(--ed-text-muted);
		white-space: nowrap;
	}

	.tool-group {
		display: flex;
		align-items: center;
		gap: 4px;
	}


	.error {
		color: var(--ed-danger);
	}

	.btn {
		padding: 4px 8px;
		border: 1px solid var(--ed-border);
		border-radius: 3px;
		background: var(--ed-bg);
		color: var(--ed-text);
		cursor: pointer;
		font: inherit;
		font-size: 12px;
	}

	.btn:hover:not(:disabled) {
		background: var(--ed-bg-sunken);
	}

	.btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.btn.small {
		padding: 2px 6px;
		font-size: 11px;
	}

	.btn.tiny {
		padding: 1px 4px;
		font-size: 10px;
	}

	.btn-accent {
		border-color: var(--ed-accent);
		background: var(--ed-accent);
		color: var(--ed-on-color);
	}

	.btn-accent:hover:not(:disabled) {
		background: var(--ed-accent-hover);
	}

	.btn.danger {
		color: var(--ed-danger);
	}

	.line-list {
		flex: 1;
		overflow-y: auto;
		padding: 8px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.line-row {
		display: flex;
		gap: 6px;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		background: var(--ed-bg);
		padding: 6px;
	}

	.line-row.active {
		border-color: var(--ed-accent);
		background: color-mix(in srgb, var(--ed-accent) 6%, var(--ed-bg));
	}

	.line-row.selected {
		box-shadow: inset 0 0 0 1px var(--ed-accent);
	}

	.line-row.drag-over {
		border-style: dashed;
		border-color: var(--ed-accent);
	}

	.line-grip {
		display: flex;
		align-items: center;
		padding: 0 2px;
		border: 0;
		background: none;
		color: var(--ed-text-faint);
		cursor: grab;
		user-select: none;
		letter-spacing: -2px;
		font: inherit;
	}

	.line-grip:active {
		cursor: grabbing;
	}

	.line-main {
		display: flex;
		flex-direction: column;
		gap: 5px;
		min-width: 0;
		flex: 1;
	}

	.line-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}

	.line-number {
		min-width: 1.5em;
		padding: 0;
		border: 0;
		background: none;
		color: var(--ed-text-faint);
		cursor: pointer;
		font: inherit;
		font-size: 11px;
		font-variant-numeric: tabular-nums;
	}

	.line-number:hover {
		color: var(--ed-accent);
	}

	.line-actions {
		display: flex;
		gap: 4px;
		margin-left: auto;
	}

	.line-text {
		padding: 2px 0;
		border: 0;
		background: none;
		color: var(--ed-text);
		cursor: text;
		font: inherit;
		font-size: 14px;
		text-align: left;
		white-space: pre-wrap;
		word-break: break-word;
	}

	.line-text:hover {
		color: var(--ed-accent);
	}

	.text-edit {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.text-edit textarea {
		width: 100%;
		min-height: 3em;
		padding: 4px 6px;
		border: 1px solid var(--ed-border);
		border-radius: 3px;
		background: var(--ed-bg-sunken);
		color: var(--ed-text);
		font: inherit;
		font-size: 14px;
		resize: vertical;
	}

	.text-actions {
		display: flex;
		gap: 4px;
	}

	.word-row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 6px;
	}

	.word-block {
		display: inline-flex;
		flex-direction: column;
		gap: 2px;
	}

	.block-chords {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 2px;
		min-height: 1.1em;
	}

	.block-chord {
		padding: 0 4px;
		border: 1px solid color-mix(in srgb, var(--ed-accent) 35%, var(--ed-border));
		border-radius: 3px;
		background: var(--ed-bg-sunken);
		color: var(--ed-accent);
		cursor: pointer;
		font: inherit;
		font-size: 10px;
		font-weight: 600;
		line-height: 1.5;
	}

	.block-chord:hover,
	.block-chord.active {
		border-color: var(--ed-accent);
		background: color-mix(in srgb, var(--ed-accent) 15%, var(--ed-bg));
	}

	.block-chord.add {
		border-style: dashed;
		color: var(--ed-text-faint);
		font-weight: 400;
	}

	.block-chord-input {
		width: 5em;
		padding: 2px 4px;
		border: 1px solid var(--ed-border);
		border-radius: 3px;
		background: var(--ed-bg);
		color: var(--ed-text);
		font: inherit;
		font-size: 10px;
	}

	.word-chip {
		display: inline-flex;
		align-items: baseline;
		gap: 4px;
		padding: 2px 5px;
		border: 1px solid var(--ed-border);
		border-radius: 3px;
		background: var(--ed-bg-sunken);
		color: var(--ed-text);
		font: inherit;
		font-size: 11px;
		cursor: pointer;
	}

	.word-chip:hover,
	.word-chip.selected {
		border-color: var(--ed-accent);
	}

	.word-chip.active .word-text {
		color: var(--ed-accent);
		font-weight: 600;
	}

	.word-text {
		white-space: pre;
	}

	.chip-time,
	.block-time {
		color: var(--ed-text-faint);
		font-size: 9px;
		font-variant-numeric: tabular-nums;
	}

	.block-error {
		font-size: 10px;
	}

	.chip-remove {
		padding: 0 2px;
		border: 0;
		background: none;
		color: var(--ed-text-muted);
		cursor: pointer;
		font: inherit;
		line-height: 1;
	}

	.chip-remove:hover {
		color: var(--ed-danger);
	}

	.no-words {
		margin: 0;
		color: var(--ed-text-faint);
		font-size: 11px;
	}

	.empty {
		margin: 16px;
		color: var(--ed-text-muted);
	}

	.keyboard-hint {
		margin: 0;
		padding: 5px 10px;
		border-top: 1px solid var(--ed-border);
		color: var(--ed-text-faint);
		font-size: 10px;
	}
</style>
