<script lang="ts">
  /**
   * JamSyncComponent.svelte
   * Ported to Svelte for the band management platform.
   * Handles: 4/4 Time, 16th note subdivisions, and drift-quantized markers.
   */
  import { derived } from 'svelte/store';
  // Assuming syncStore is imported from your local store file
  import { syncStore } from '@/Stores/SyncStore.svelte';

  // Props to determine the layout mode
  export let mode: 'drummer' | 'tablet' | 'phone' = 'drummer';

  /**
   * Reactive state derived from the syncStore.
   * Uses playbackTimeMilliseconds and markers to calculate quantized position.
   */
  const displayState = derived(syncStore, ($s) => {
    const playbackTime = $s.playbackTimeMilliseconds || 0;
    const totalDuration = $s.currentSong?.durationMilliseconds || 1;
    const markers = $s.currentSongMarkers || [];

    // 1. Find anchor points for quantization (Drift handling)
    const nextIndex = markers.findIndex(m => m.timeMs > playbackTime);
    const prev = markers[nextIndex - 1] || { timeMs: 0, name: 'Song', color: '#334155' };
    const next = markers[nextIndex] || { timeMs: totalDuration, name: 'End', color: '#334155' };

    // 2. Interpolate progress within the current warped segment
    const segmentDuration = next.timeMs - prev.timeMs;
    const timeInSegment = playbackTime - prev.timeMs;
    const segmentProgress = Math.max(0, Math.min(1, timeInSegment / (segmentDuration || 1)));
    
    // 3. Calculate exact musical position
    const hasBeatMapping = typeof prev.beat === 'number' && typeof next.beat === 'number';
    const beatsInSegment = hasBeatMapping ? next.beat! - prev.beat! : 0;
    const exactBeatPosition = hasBeatMapping ? prev.beat! + (segmentProgress * beatsInSegment) : 0;

    // 4. Determine rhythmic components for 4/4
    const barBeat = ((Math.floor(exactBeatPosition - 1)) % 4) + 1;
    const isDownbeat = hasBeatMapping && barBeat === 1 && (exactBeatPosition % 1) < 0.25;

    // 5. 16th note subdivisions (1 e & a)
    const subIndex = hasBeatMapping ? Math.floor((exactBeatPosition % 1) * 4) : 0;
    const subLabels = ['', 'e', '&', 'a'];

    return {
      displayBeat: hasBeatMapping ? barBeat : null,
      subdivision: subLabels[subIndex],
      isDownbeat,
      rotation: segmentProgress * 360,
      songProgress: (playbackTime / totalDuration) * 100,
      currentSection: prev.name,
      nextSection: next.name
    };
  });

  // UI Theme Constants
  const colors = {
    bg: '#0a0b10',
    cobalt: '#3b82f6',
    electric: '#60a5fa',
    dark: '#1e293b'
  };
</script>

<div class="jam-container {mode}" style="--bg: {colors.bg}; --primary: {colors.cobalt}; --accent: {colors.electric};">
  
  {#if mode === 'drummer'}
    <div class="drummer-layout">
      <!-- VISUAL METRONOME COCKPIT -->
      <div class="ring-system">
        <svg viewBox="0 0 100 100">
          <!-- Outer Ring: Total Song Progress -->
          <circle class="track" cx="50" cy="50" r="48" />
          <circle 
            class="progress-outer" 
            cx="50" cy="50" r="48" 
            style="stroke-dasharray: {$displayState.songProgress * 3.01} 301" 
          />

          <!-- Middle Ring: Quarter Note Segments (1 2 3 4) -->
          <circle 
            class="segments-base" 
            cx="50" cy="50" r="38" 
            style="stroke-dasharray: 58 2; stroke-dashoffset: 29;" 
          />
          <circle 
            class="segment-active" 
            cx="50" cy="50" r="38"
            style="
              stroke-dasharray: 58 181; 
              transform: rotate({(($displayState.displayBeat ?? 1) - 1) * 90 - 90}deg);
              transform-origin: center;
            "
          />

          <!-- Center Orb: Downbeat Pulse -->
          <circle 
            class="center-orb" 
            class:pulse={$displayState.isDownbeat} 
            cx="50" cy="50" r="12" 
          />

          <!-- Groove Sweep: Subdivisions -->
          <line 
            class="sweep"
            x1="50" y1="50" x2="50" y2="5" 
            transform="rotate({$displayState.rotation} 50 50)" 
          />
        </svg>

        <!-- BEAT READOUT -->
        <div class="count-overlay">
          {#if $displayState.displayBeat !== null}
            <span class="main-num" class:highlight={$displayState.isDownbeat}>
              {$displayState.displayBeat}
            </span>
            <span class="sub-num">
              {$displayState.subdivision}
            </span>
          {:else}
            <span class="section-readout">{$displayState.currentSection}</span>
          {/if}
        </div>
      </div>

      <!-- METADATA -->
      <div class="info-footer">
        <div class="section-badge">{$displayState.currentSection}</div>
        <div class="next-cue">NEXT: {$displayState.nextSection}</div>
      </div>
    </div>

  {:else if mode === 'tablet'}
    <div class="tablet-layout">
      <div class="side-strip">
        <div class="mini-beat">{$displayState.displayBeat}</div>
        <div class="progress-bar-vertical">
          <div class="fill" style="height: {$displayState.songProgress}%"></div>
        </div>
      </div>
      <div class="main-content">
        <slot name="content"><!-- Render Tabs or Lyrics here --></slot>
      </div>
    </div>

  {:else}
    <div class="phone-layout">
      <div class="top-meta">
         <span>{$displayState.currentSection}</span>
         <span class="next-label">➔ {$displayState.nextSection}</span>
      </div>
      <div class="lyrics-view">
        <slot name="lyrics"></slot>
      </div>
      <div class="compact-pulse" class:active={$displayState.isDownbeat}>
        {$displayState.displayBeat}{$displayState.subdivision}
      </div>
    </div>
  {/if}
</div>

<style>
  .jam-container {
    background: var(--bg);
    color: var(--sg-text-strong);
    font-family: 'Inter', sans-serif;
    height: 100vh;
    width: 100vw;
    overflow: hidden;
  }

  /* DRUMMER MODE STYLES */
  .drummer-layout {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100%;
    padding: 2rem;
  }

  .ring-system {
    position: relative;
    width: 85vmin;
    height: 85vmin;
  }

  svg { width: 100%; height: 100%; transform: rotate(-90deg); }
  circle { fill: none; stroke-linecap: round; }
  
  .track { stroke: var(--sg-surface-raised); stroke-width: 1; }
  .progress-outer { stroke: var(--primary); stroke-width: 2; transition: stroke-dasharray 0.3s ease; }
  
  .segments-base { stroke: var(--sg-surface-raised); stroke-width: 8; }
  .segment-active { stroke: var(--sg-text-strong); stroke-width: 10; transition: transform 0.1s ease-out; }

  .center-orb { fill: var(--sg-surface-raised); transition: all 0.1s ease; }
  .center-orb.pulse { fill: var(--primary); filter: drop-shadow(0 0 20px var(--primary)); }

  .sweep { stroke: var(--accent); stroke-width: 2; stroke-linecap: round; }

  .count-overlay {
    position: absolute;
    top: 50%; left: 50%;
    transform: translate(-50%, -50%);
    display: flex; align-items: baseline; gap: 0.5rem;
  }

  .main-num { font-size: 20rem; font-weight: 900; line-height: 1; }
  .main-num.highlight { color: var(--primary); text-shadow: 0 0 50px rgba(59,130,246,0.5); }
  .sub-num { font-size: 8rem; font-weight: 300; color: var(--accent); width: 6rem; }

  .info-footer {
    margin-top: 2rem;
    display: flex; gap: 2rem; align-items: center;
  }

  .section-badge { background: var(--sg-surface-raised); padding: 0.5rem 1.5rem; border-radius: 99px; font-weight: bold; }
  .next-cue { color: var(--sg-text-muted); font-weight: 500; letter-spacing: 0.05em; }

  /* TABLET/PHONE ADAPTATIONS */
  .tablet-layout { display: flex; height: 100%; }
  .side-strip { width: 80px; background: var(--sg-surface-solid); display: flex; flex-direction: column; align-items: center; padding: 1rem 0; }
  .mini-beat { font-size: 3rem; font-weight: 900; color: var(--primary); }

  .phone-layout { display: grid; grid-template-rows: auto 1fr auto; height: 100%; padding: 1rem; }
  .compact-pulse { background: var(--primary); padding: 1rem; text-align: center; font-size: 2rem; font-weight: bold; }
  .compact-pulse.active { background: var(--sg-accent-contrast); color: var(--primary); }
</style>
