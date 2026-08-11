import { state } from './state.js';

const TAU = Math.PI * 2;
const PHASE_EPSILON = 1e-14;

function readSample(sample, index) {
  const value = typeof sample === 'number' ? sample : sample?.value;

  if (!Number.isFinite(value)) {
    throw new TypeError(`Sample ${index} does not contain a finite value.`);
  }

  return value;
}

function validateHarmonicCount(numHarmonics) {
  if (!Number.isInteger(numHarmonics) || numHarmonics < 0) {
    throw new RangeError('numHarmonics must be a non-negative integer.');
  }
}

/**
 * Return the multiplier that turns a normalized complex DFT coefficient into
 * the amplitude of its corresponding real cosine.
 *
 * Positive and negative frequency coefficients form conjugate pairs, so an
 * ordinary positive-frequency bin contributes twice its complex magnitude.
 * DC and (for even sample counts) Nyquist are self-conjugate and are not doubled.
 */
export function getOneSidedScale(freq, sampleCount) {
  const isDC = freq === 0;
  const isNyquist = sampleCount % 2 === 0 && freq === sampleCount / 2;
  return isDC || isNyquist ? 1 : 2;
}

/**
 * Compute normalized, one-sided DFT bins for a real-valued signal.
 *
 * `real` and `imag` are X[k] / N, matching the displayed DFT equation.
 * `amplitude` is the physical peak amplitude of the real cosine represented by
 * the bin, which is what the spectrum, phasors, and ANC controls should display.
 */
export function computeDFT(timeData, numHarmonics = state.numHarmonics) {
  if (!Array.isArray(timeData) || timeData.length === 0) {
    throw new RangeError('timeData must be a non-empty array of samples.');
  }

  validateHarmonicCount(numHarmonics);

  const sampleCount = timeData.length;
  const values = timeData.map(readSample);
  const oneSidedBinCount = Math.floor(sampleCount / 2) + 1;
  const binCount = Math.min(numHarmonics, oneSidedBinCount);
  const bins = [];

  for (let freq = 0; freq < binCount; freq += 1) {
    let real = 0;
    let imag = 0;

    for (let n = 0; n < sampleCount; n += 1) {
      const angle = (TAU * freq * n) / sampleCount;
      real += values[n] * Math.cos(angle);
      imag -= values[n] * Math.sin(angle);
    }

    real /= sampleCount;
    imag /= sampleCount;

    const coefficientAmplitude = Math.hypot(real, imag);
    const oneSidedScale = getOneSidedScale(freq, sampleCount);
    const componentReal = real * oneSidedScale;
    const componentImag = imag * oneSidedScale;
    const amplitude = Math.hypot(componentReal, componentImag);
    const phase = coefficientAmplitude > PHASE_EPSILON
      ? Math.atan2(componentImag, componentReal)
      : 0;
    const isDC = freq === 0;
    const isNyquist = sampleCount % 2 === 0 && freq === sampleCount / 2;

    bins.push({
      freq,
      amplitude,
      phase,
      real,
      imag,
      componentReal,
      componentImag,
      coefficientAmplitude,
      oneSidedScale,
      isDC,
      isNyquist,
      sampleCount,
    });
  }

  return bins;
}

/**
 * Reconstruct a real signal value at angle `t` from one-sided DFT bins.
 *
 * Computed bins use their normalized complex coefficients, including the exact
 * DC/Nyquist multipliers. Simple `{ freq, amplitude, phase }` bins are accepted
 * too, which lets the same helper reconstruct cancellation and residual waves.
 */
export function reconstructOneSided(bins, t) {
  if (!Array.isArray(bins)) {
    throw new TypeError('bins must be an array.');
  }

  if (!Number.isFinite(t)) {
    throw new TypeError('Reconstruction time must be a finite number.');
  }

  return bins.reduce((value, bin, index) => {
    const freq = bin?.freq ?? index;

    if (!Number.isFinite(freq)) {
      throw new TypeError(`Bin ${index} does not contain a finite frequency.`);
    }

    const angle = freq * t;

    if (Number.isFinite(bin?.real) && Number.isFinite(bin?.imag)) {
      const inferredNyquist = bin?.isNyquist
        || (
          Number.isInteger(bin?.sampleCount)
          && bin.sampleCount % 2 === 0
          && freq === bin.sampleCount / 2
        );
      const scale = Number.isFinite(bin.oneSidedScale)
        ? bin.oneSidedScale
        : (freq === 0 || inferredNyquist ? 1 : 2);

      return value + scale * (
        bin.real * Math.cos(angle) - bin.imag * Math.sin(angle)
      );
    }

    const amplitude = bin?.amplitude ?? 0;
    const phase = bin?.phase ?? 0;

    if (!Number.isFinite(amplitude) || !Number.isFinite(phase)) {
      throw new TypeError(`Bin ${index} has invalid amplitude or phase data.`);
    }

    return value + amplitude * Math.cos(angle + phase);
  }, 0);
}

// A readable alias for consumers that describe the operation rather than its
// representation.
export const reconstructSignal = reconstructOneSided;
