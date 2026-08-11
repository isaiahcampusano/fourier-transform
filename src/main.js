import './style.css';

import {
  autoMatch,
  getCancellationBins,
  getResidualBins,
  resetCancellation,
} from './ancController.js';
import { computeDFT } from './dft.js';
import { createEpicycleRenderer } from './epicycleRenderer.js';
import { renderFormula } from './formulaUI.js';
import { createSpectrumRenderer } from './spectrumRenderer.js';
import { state } from './state.js';
import { bindUI, syncControlUI } from './uiBindings.js';
import { generateWave } from './waveforms.js';

const TAU = Math.PI * 2;
const ROTATION_SPEED = 0.92;

const epicycleCanvas = document.querySelector('#epicycleCanvas');
const spectrumCanvas = document.querySelector('#spectrumCanvas');
const formulaBox = document.querySelector('#formula-box');

let cachedCancellation = [];
let cachedResidual = [];
let animationFrameId = 0;
let lastFrameTime = performance.now();

function findDominantBin(bins) {
  if (!bins.length) return 0;
  const candidates = bins.length > 1 ? bins.slice(1) : bins;
  const offset = bins.length > 1 ? 1 : 0;

  return candidates.reduce(
    (bestIndex, bin, index) => (
      bin.amplitude > candidates[bestIndex].amplitude ? index : bestIndex
    ),
    0,
  ) + offset;
}

function refreshDerivedWaves() {
  cachedCancellation = getCancellationBins();
  cachedResidual = getResidualBins(state.freqBins, cachedCancellation);
}

function drawEpicycles() {
  epicycleRenderer.draw(
    state.time,
    state.freqBins,
    cachedCancellation,
    cachedResidual,
  );
}

function updateUI() {
  refreshDerivedWaves();
  syncControlUI();
  renderFormula(formulaBox);
  spectrumRenderer.draw();
  drawEpicycles();
}

function recomputeSignal(waveType) {
  state.waveType = waveType;
  state.timeData = generateWave(waveType, state.sampleRate);
  state.freqBins = computeDFT(state.timeData, state.numHarmonics);
  state.selectedBinIndex = findDominantBin(state.freqBins);
  state.time = 0;
  resetCancellation();
  updateUI();
}

function selectFrequency(index) {
  if (!Number.isInteger(index) || index < 0 || index >= state.freqBins.length) {
    return;
  }

  if (state.selectedBinIndex !== index) {
    state.selectedBinIndex = index;
    resetCancellation();
  }
  updateUI();
}

const epicycleRenderer = createEpicycleRenderer(epicycleCanvas);
const spectrumRenderer = createSpectrumRenderer(spectrumCanvas, {
  onSelect: selectFrequency,
});

const unbindUI = bindUI({
  onWaveTypeChange: recomputeSignal,
  onControlChange: updateUI,
  onAutoMatch() {
    autoMatch();
    updateUI();
  },
  onReset() {
    resetCancellation();
    updateUI();
  },
  onLayerChange: drawEpicycles,
});

function animate(now) {
  const deltaSeconds = Math.min(0.05, Math.max(0, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  state.time = (state.time + deltaSeconds * ROTATION_SPEED) % TAU;
  drawEpicycles();
  animationFrameId = requestAnimationFrame(animate);
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function startAnimation() {
  cancelAnimationFrame(animationFrameId);
  animationFrameId = 0;
  lastFrameTime = performance.now();

  if (!reducedMotion.matches && !document.hidden) {
    animationFrameId = requestAnimationFrame(animate);
  } else {
    drawEpicycles();
  }
}

function handleVisibilityChange() {
  startAnimation();
}

document.addEventListener('visibilitychange', handleVisibilityChange);
reducedMotion.addEventListener('change', startAnimation);

// First paint: the composite signal's strongest non-DC bin is selected and the
// anti-wave starts at zero so the learner can see what changes after matching.
recomputeSignal(state.waveType);
startAnimation();

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    cancelAnimationFrame(animationFrameId);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    reducedMotion.removeEventListener('change', startAnimation);
    spectrumRenderer.destroy();
    epicycleRenderer.destroy();
    unbindUI();
  });
}
