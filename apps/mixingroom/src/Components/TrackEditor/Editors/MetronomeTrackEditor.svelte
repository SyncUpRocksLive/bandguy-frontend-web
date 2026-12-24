<script lang="ts">
	import type { Track } from '@shared/services/syncuprocks/musician/Types';

	interface Props {
		track: Track;
		onchange?: (track: Track) => void;
	}

	const { track, onchange }: Props = $props();

	let config = $derived(track.configuration ? JSON.parse(track.configuration) : {});
	let bpm = $derived(config.bpm || 120);
	let timeSignature = $derived(config.timeSignature || '4/4');
	let accentPattern = $derived(config.accentPattern || '1-0-0-0');
	let isTapping = $state(false);
	let lastTapTime = 0;

	export function isStateValid(): [isValid: boolean, errorMessage: string] {
		// TODO: Implement real validation logic based on track configuration and content
		return [true, ''];
	}
	
	export function save() {
		console.log('MetronomeTrackEditor: Save invoked, current track state:', track);
	}

	function updateConfig() {
		// const newConfig = {
		// 	bpm,
		// 	timeSignature,
		// 	accentPattern
		// };
		// onchange?.({
		// 	...track,
		// 	configuration: JSON.stringify(newConfig)
		// });
	}

	function handleBpmChange(value: number) {
		// bpm = Math.max(20, Math.min(300, value));
		// updateConfig();
	}

	function handleTimeSignatureChange(value: string) {
		// timeSignature = value;
		// updateConfig();
	}

	function handleAccentPatternChange(value: string) {
		// accentPattern = value;
		// updateConfig();
	}

	function handleTapTempo() {
		// const now = Date.now();
		// if (isTapping && lastTapTime > 0 && now - lastTapTime < 3000) {
		// 	const interval = now - lastTapTime;
		// 	const newBpm = Math.round(60000 / interval);
		// 	handleBpmChange(newBpm);
		// } else {
		// 	isTapping = true;
		// }
		// lastTapTime = now;

		// // Reset tapping mode after 3 seconds of inactivity
		// setTimeout(() => {
		// 	isTapping = false;
		// 	lastTapTime = 0;
		// }, 3000);
	}


    // import { syncStore } from '@/Stores/SyncStore.svelte';

    // let lastBeat = 0;
    // const bpm = 120; // This should come from your song object
    // const msPerBeat = 60000 / bpm;

    // function frame(time) {
    //     const currentTime = $syncStore.playbackTimeMilliseconds;
        
    //     if (currentTime - lastBeat >= msPerBeat) {
    //         triggerVisualFlash();
    //         lastBeat = currentTime;
    //     }
        
    //     requestAnimationFrame(frame);
    // }

</script>

<div class="metronome-editor">
	<div class="editor-section">
		<h4>Tempo</h4>

		<div class="form-group">
			<label for="bpm-input">BPM (Beats Per Minute)</label>
			<div class="bpm-group">
				<input
					id="bpm-input"
					type="number"
					min="20"
					max="300"
					value={bpm}
					onchange={(e) => handleBpmChange(parseInt((e.target as HTMLInputElement).value))}
				/>
				<button class="btn btn-tap" class:tapping={isTapping} onclick={handleTapTempo}>
					{isTapping ? 'Tap again...' : 'Tap Tempo'}
				</button>
			</div>
		</div>

		<div class="form-group">
			<label for="time-sig-select">Time Signature</label>
			<select
				id="time-sig-select"
				value={timeSignature}
				onchange={(e) => handleTimeSignatureChange((e.target as HTMLSelectElement).value)}
			>
				<option value="2/4">2/4</option>
				<option value="3/4">3/4</option>
				<option value="4/4">4/4</option>
				<option value="6/8">6/8</option>
				<option value="5/4">5/4</option>
				<option value="7/8">7/8</option>
			</select>
		</div>
	</div>

	<div class="editor-section">
		<h4>Accent Pattern</h4>
		<div class="form-group">
			<label for="accent-input"
				>Pattern <span class="help-text">(1 = accent, 0 = regular, separated by hyphens)</span></label
			>
			<input
				id="accent-input"
				type="text"
				value={accentPattern}
				placeholder="1-0-0-0"
				onchange={(e) => handleAccentPatternChange((e.target as HTMLInputElement).value)}
			/>
		</div>

		<div class="preview-section">
			<h5>Pattern Preview</h5>
			<div class="accent-preview">
				{#each accentPattern.split('-') as beat, idx}
					<div class="beat" class:accent={beat === '1'}>
						{beat === '1' ? '●' : '○'}
					</div>
				{/each}
			</div>
		</div>
	</div>

	<div class="editor-section">
		<h4>Preview</h4>
		<div class="preview-display">
			<p>
				<strong>Current BPM:</strong>
				<code>{bpm}</code>
				bpm
			</p>
			<p>
				<strong>Time Signature:</strong>
				<code>{timeSignature}</code>
			</p>
			<p>
				<strong>Accent Pattern:</strong>
				<code>{accentPattern}</code>
			</p>
		</div>
	</div>
</div>

<style>
	.metronome-editor {
		display: flex;
		flex-direction: column;
		gap: 24px;
		max-width: 500px;
	}

	.editor-section {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.editor-section h4 {
		margin: 0;
		font-size: 14px;
		font-weight: 600;
		color: var(--ed-text);
		text-transform: uppercase;
		letter-spacing: 0.5px;
	}

	.editor-section h5 {
		margin: 0;
		font-size: 12px;
		font-weight: 500;
		color: var(--ed-text-muted);
		text-transform: uppercase;
	}

	.form-group {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.form-group label {
		font-size: 13px;
		font-weight: 500;
		color: var(--ed-text);
	}

	.help-text {
		display: inline;
		font-size: 12px;
		font-weight: normal;
		color: var(--ed-text-faint);
		margin-left: 8px;
	}

	.bpm-group {
		display: flex;
		gap: 12px;
		align-items: center;
	}

	#bpm-input {
		width: 100px;
		padding: 8px 12px;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		font-size: 14px;
		text-align: center;
	}

	#bpm-input:focus {
		outline: none;
		border-color: var(--ed-accent);
		box-shadow: 0 0 0 3px var(--ed-accent-soft);
	}

	.btn-tap {
		padding: 8px 16px;
		background-color: var(--ed-bg);
		color: var(--ed-text);
		border: 2px solid var(--ed-border);
		border-radius: 4px;
		cursor: pointer;
		font-size: 13px;
		font-weight: 500;
		transition: all 0.2s;
	}

	.btn-tap:hover {
		border-color: var(--ed-accent);
		color: var(--ed-accent);
	}

	.btn-tap.tapping {
		background-color: var(--ed-accent);
		color: var(--ed-on-color);
		border-color: var(--ed-accent);
		animation: pulse 0.5s;
	}

	@keyframes pulse {
		0% {
			transform: scale(1);
		}
		50% {
			transform: scale(1.05);
		}
		100% {
			transform: scale(1);
		}
	}

	#time-sig-select,
	#accent-input {
		padding: 8px 12px;
		border: 1px solid var(--ed-border);
		border-radius: 4px;
		font-size: 14px;
		background-color: var(--ed-bg);
	}

	#time-sig-select:focus,
	#accent-input:focus {
		outline: none;
		border-color: var(--ed-accent);
		box-shadow: 0 0 0 3px var(--ed-accent-soft);
	}

	.preview-section {
		margin-top: 12px;
		padding-top: 12px;
		border-top: 1px solid var(--ed-border-subtle);
	}

	.accent-preview {
		display: flex;
		gap: 8px;
		margin-top: 12px;
	}

	.beat {
		width: 40px;
		height: 40px;
		display: flex;
		align-items: center;
		justify-content: center;
		border: 2px solid var(--ed-border);
		border-radius: 4px;
		font-size: 20px;
		color: var(--ed-text-faint);
		background-color: var(--ed-bg-hover);
		transition: all 0.2s;
	}

	.beat.accent {
		background-color: var(--ed-warning);
		border-color: var(--ed-warning-strong);
		color: var(--ed-text);
		font-weight: bold;
	}

	.preview-display {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.preview-display p {
		margin: 0;
		font-size: 13px;
	}

	.preview-display code {
		background-color: var(--ed-bg-sunken);
		padding: 2px 6px;
		border-radius: 3px;
		font-family: 'Courier New', monospace;
		color: var(--ed-text-muted);
	}
</style>
