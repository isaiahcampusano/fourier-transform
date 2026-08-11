import {
  getResidualBins,
  getSelectedBin,
  wrapDegrees,
} from './ancController.js';
import { state } from './state.js';

const TO_DEGREES = 180 / Math.PI;
const SIGNAL_EPSILON = 1e-5;

function getElements() {
  return {
    waveType: document.querySelector('#waveType'),
    selectedFreq: document.querySelector('#selectedFreq'),
    origAmp: document.querySelector('#origAmp'),
    origPhase: document.querySelector('#origPhase'),
    cancelAmp: document.querySelector('#cancelAmp'),
    cancelAmpVal: document.querySelector('#cancelAmpVal'),
    cancelPhase: document.querySelector('#cancelPhase'),
    cancelPhaseVal: document.querySelector('#cancelPhaseVal'),
    autoMatchBtn: document.querySelector('#autoMatchBtn'),
    resetBtn: document.querySelector('#resetBtn'),
    showOriginal: document.querySelector('#showOriginal'),
    showCancel: document.querySelector('#showCancel'),
    showResidual: document.querySelector('#showResidual'),
    zeroBinMessage: document.querySelector('#zeroBinMessage'),
    cancellationStatus: document.querySelector('#cancellationStatus'),
  };
}

function setRangeProgress(input) {
  const min = Number(input.min);
  const max = Number(input.max);
  const value = Number(input.value);
  const progress = ((value - min) / (max - min)) * 100;
  input.style.setProperty('--range-progress', `${Math.min(100, Math.max(0, progress))}%`);
}

function renderCancellationStatus(container, bin) {
  container.classList.remove('matched');

  if (!bin || bin.amplitude < SIGNAL_EPSILON) {
    container.innerHTML = `
      <span class="status-orbit" aria-hidden="true"></span>
      <p><strong>No useful energy here.</strong> Choose one of the taller bars.</p>
    `;
    return;
  }

  if (state.cancelAmplitude < SIGNAL_EPSILON) {
    container.innerHTML = `
      <span class="status-orbit" aria-hidden="true"></span>
      <p><strong>No anti-wave yet.</strong> Adjust the controls or use auto-match.</p>
    `;
    return;
  }

  const residualBins = getResidualBins();
  const residualBin = residualBins[state.selectedBinIndex];
  const remainingRatio = residualBin.amplitude / bin.amplitude;

  if (remainingRatio < 0.005) {
    const otherEnergy = residualBins.reduce(
      (sum, residual, index) => (
        index === state.selectedBinIndex ? sum : sum + residual.amplitude
      ),
      0,
    );
    const resultMessage = otherEnergy < SIGNAL_EPSILON
      ? 'The residual waveform is essentially flat.'
      : 'Other frequencies still remain.';
    container.classList.add('matched');
    container.innerHTML = `
      <span class="status-orbit" aria-hidden="true"></span>
      <p><strong>Bin ${bin.freq} is canceled.</strong> ${resultMessage}</p>
    `;
    return;
  }

  const percentage = Math.min(999, Math.round(remainingRatio * 100));
  const direction = remainingRatio > 1.02
    ? 'The anti-wave is making this frequency louder.'
    : 'Tune amplitude and phase to bring it closer to zero.';
  container.innerHTML = `
    <span class="status-orbit" aria-hidden="true"></span>
    <p><strong>${percentage}% of bin ${bin.freq} remains.</strong> ${direction}</p>
  `;
}

/** Synchronize labels, sliders, disabled states, and cancellation feedback. */
export function syncControlUI() {
  const elements = getElements();
  const bin = getSelectedBin();
  const hasSignal = Boolean(bin && bin.amplitude >= SIGNAL_EPSILON);

  elements.waveType.value = state.waveType;
  elements.selectedFreq.textContent = bin ? String(bin.freq) : '—';
  elements.origAmp.textContent = bin ? bin.amplitude.toFixed(3) : '—';
  elements.origPhase.textContent = bin
    ? wrapDegrees(bin.phase * TO_DEGREES).toFixed(1)
    : '—';

  elements.cancelAmp.value = String(state.cancelAmplitude);
  elements.cancelPhase.value = String(state.cancelPhaseDeg);
  elements.cancelAmpVal.value = state.cancelAmplitude.toFixed(3);
  elements.cancelAmpVal.textContent = state.cancelAmplitude.toFixed(3);
  elements.cancelPhaseVal.value = `${Math.round(state.cancelPhaseDeg)}°`;
  elements.cancelPhaseVal.textContent = `${Math.round(state.cancelPhaseDeg)}°`;

  elements.cancelAmp.disabled = !hasSignal;
  // A DC offset has no rotating phase; auto-match still chooses its sign.
  elements.cancelPhase.disabled = !hasSignal || Boolean(bin?.isDC);
  elements.autoMatchBtn.disabled = !hasSignal;
  elements.zeroBinMessage.hidden = hasSignal;
  elements.showOriginal.checked = state.showOriginal;
  elements.showCancel.checked = state.showCancel;
  elements.showResidual.checked = state.showResidual;

  setRangeProgress(elements.cancelAmp);
  setRangeProgress(elements.cancelPhase);
  renderCancellationStatus(elements.cancellationStatus, bin);

  if (bin) {
    elements.cancelAmp.setAttribute(
      'aria-valuetext',
      `${state.cancelAmplitude.toFixed(3)} amplitude for frequency bin ${bin.freq}`,
    );
    elements.cancelPhase.setAttribute(
      'aria-valuetext',
      `${Math.round(state.cancelPhaseDeg)} degrees for frequency bin ${bin.freq}`,
    );
  }
}

/** Wire DOM events to the state-changing callbacks owned by the app entrypoint. */
export function bindUI({
  onWaveTypeChange,
  onControlChange,
  onAutoMatch,
  onReset,
  onLayerChange,
} = {}) {
  const elements = getElements();
  const removers = [];

  function listen(element, event, handler) {
    element.addEventListener(event, handler);
    removers.push(() => element.removeEventListener(event, handler));
  }

  listen(elements.waveType, 'change', (event) => {
    onWaveTypeChange?.(event.target.value);
  });

  listen(elements.cancelAmp, 'input', (event) => {
    state.cancelAmplitude = Math.max(0, Number(event.target.value));
    onControlChange?.();
  });

  listen(elements.cancelPhase, 'input', (event) => {
    state.cancelPhaseDeg = Number(event.target.value);
    onControlChange?.();
  });

  listen(elements.autoMatchBtn, 'click', () => onAutoMatch?.());
  listen(elements.resetBtn, 'click', () => onReset?.());

  [
    [elements.showOriginal, 'showOriginal'],
    [elements.showCancel, 'showCancel'],
    [elements.showResidual, 'showResidual'],
  ].forEach(([element, stateKey]) => {
    listen(element, 'change', (event) => {
      state[stateKey] = event.target.checked;
      onLayerChange?.();
    });
  });

  return () => removers.forEach((remove) => remove());
}
