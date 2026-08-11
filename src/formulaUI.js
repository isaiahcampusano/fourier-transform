import { wrapDegrees } from './ancController.js';
import { state } from './state.js';

const TO_DEGREES = 180 / Math.PI;
const ZERO_EPSILON = 1e-10;

function formatNumber(value, digits = 4) {
  if (!Number.isFinite(value) || Math.abs(value) < ZERO_EPSILON) {
    return '0.0000';
  }

  return value.toFixed(digits);
}

function createMiniPhasor(bin) {
  const phase = Number.isFinite(bin.phase) ? bin.phase : 0;
  const amplitude = Math.max(bin.amplitude || 0, ZERO_EPSILON);
  const visibleLength = bin.amplitude > ZERO_EPSILON ? 35 : 0;
  const endX = 55 + visibleLength * Math.cos(phase);
  const endY = 55 - visibleLength * Math.sin(phase);
  const realX = 55 + visibleLength * Math.cos(phase);
  const imagY = 55 - visibleLength * Math.sin(phase);

  return `
    <svg class="mini-phasor" viewBox="0 0 110 110" role="img"
      aria-label="Phasor for frequency bin ${bin.freq}">
      <defs>
        <marker id="phasor-arrow" viewBox="0 0 10 10" refX="8" refY="5"
          markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#effbff" />
        </marker>
      </defs>
      <circle cx="55" cy="55" r="38" fill="none" stroke="rgba(171,218,235,.11)" />
      <line x1="9" y1="55" x2="101" y2="55" stroke="rgba(32,220,255,.28)" />
      <line x1="55" y1="101" x2="55" y2="9" stroke="rgba(255,111,121,.28)" />
      <line x1="55" y1="55" x2="${realX.toFixed(2)}" y2="55"
        stroke="#20dcff" stroke-width="2" stroke-dasharray="3 3" />
      <line x1="${realX.toFixed(2)}" y1="55" x2="${realX.toFixed(2)}" y2="${imagY.toFixed(2)}"
        stroke="#ff6f79" stroke-width="2" stroke-dasharray="3 3" />
      <line x1="55" y1="55" x2="${endX.toFixed(2)}" y2="${endY.toFixed(2)}"
        stroke="#effbff" stroke-width="2.2" marker-end="url(#phasor-arrow)" />
      <circle cx="55" cy="55" r="2.5" fill="#effbff" />
      <text x="96" y="50" fill="#20dcff" font-size="7">Re</text>
      <text x="59" y="12" fill="#ff6f79" font-size="7">Im</text>
    </svg>
  `;
}
/** Render the normalized DFT equation and the selected complex coefficient. */
export function renderFormula(container, bins = state.freqBins) {
  const bin = bins[state.selectedBinIndex];

  if (!container || !bin) {
    if (container) {
      container.innerHTML = '<p class="formula-loading">Choose a frequency bin to inspect its coefficient.</p>';
    }
    return;
  }

  const sampleCount = bin.sampleCount ?? state.timeData.length;
  const coefficientMagnitude = Number.isFinite(bin.coefficientAmplitude)
    ? bin.coefficientAmplitude
    : Math.hypot(bin.real || 0, bin.imag || 0);
  const phaseDegrees = wrapDegrees((bin.phase || 0) * TO_DEGREES);
  const amplitudeNote = bin.oneSidedScale === 2
    ? `Its real-signal amplitude is 2|X<sub>${bin.freq}</sub>| = ${formatNumber(bin.amplitude, 3)}.`
    : `Its real-signal amplitude is ${formatNumber(bin.amplitude, 3)}.`;

  container.innerHTML = `
    <div class="formula-layout">
      <div class="formula-copy">
        <p class="panel-kicker">The coefficient for bin ${bin.freq}</p>
        <h3>Wrap the samples around a circle</h3>
        <p>
          Each sample contributes a tiny vector. Their average becomes
          X<sub>${bin.freq}</sub>. ${amplitudeNote}
        </p>
      </div>

      <div>
        <div class="formula-equation" aria-label="X sub ${bin.freq} equals one over ${sampleCount} times the sum of x sub n times e to the negative i two pi ${bin.freq} n over ${sampleCount}">
          <span>X<sub>${bin.freq}</sub></span>
          <span>=</span>
          <span>1/${sampleCount}</span>
          <span>∑<sub>n=0</sub><sup>${sampleCount - 1}</sup></span>
          <span>x<sub>n</sub>e<sup>−i2π·${bin.freq}n/${sampleCount}</sup></span>
          <span>=</span>
          <span class="real-token">${formatNumber(bin.real)}</span>
          <span class="imag-token">${bin.imag < 0 ? '−' : '+'} ${formatNumber(Math.abs(bin.imag))}i</span>
        </div>

        <dl class="formula-values">
          <div class="real-value">
            <dt>Real</dt>
            <dd>${formatNumber(bin.real)}</dd>
          </div>
          <div class="imag-value">
            <dt>Imaginary</dt>
            <dd>${formatNumber(bin.imag)}</dd>
          </div>
          <div>
            <dt>|X<sub>k</sub>|</dt>
            <dd>${formatNumber(coefficientMagnitude)}</dd>
          </div>
          <div class="phase-value">
            <dt>Phase</dt>
            <dd>${phaseDegrees.toFixed(1)}°</dd>
          </div>
        </dl>
      </div>

      ${createMiniPhasor(bin)}
    </div>
  `;
}
