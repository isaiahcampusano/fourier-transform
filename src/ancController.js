import { state } from './state.js';

const DEGREES_PER_RADIAN = 180 / Math.PI;
const RADIANS_PER_DEGREE = Math.PI / 180;
const PHASE_EPSILON = 1e-14;

/** Wrap an angle to the slider-friendly interval [-180, 180). */
export function wrapDegrees(degrees) {
  if (!Number.isFinite(degrees)) {
    throw new TypeError('Angle must be a finite number.');
  }

  const wrapped = ((degrees + 180) % 360 + 360) % 360 - 180;
  return Object.is(wrapped, -0) ? 0 : wrapped;
}

export function getSelectedBin(
  bins = state.freqBins,
  selectedIndex = state.selectedBinIndex,
) {
  if (!Array.isArray(bins) || !Number.isInteger(selectedIndex)) {
    return null;
  }

  return bins[selectedIndex] ?? null;
}

function getScale(bin) {
  if (Number.isFinite(bin?.oneSidedScale)) {
    return bin.oneSidedScale;
  }

  const isNyquist = bin?.isNyquist
    || (
      Number.isInteger(bin?.sampleCount)
      && bin.sampleCount % 2 === 0
      && bin.freq === bin.sampleCount / 2
    );

  return bin?.freq === 0 || isNyquist ? 1 : 2;
}

function getComponent(bin, index) {
  if (!bin) {
    return { real: 0, imag: 0 };
  }

  if (Number.isFinite(bin.componentReal) && Number.isFinite(bin.componentImag)) {
    return { real: bin.componentReal, imag: bin.componentImag };
  }

  if (Number.isFinite(bin.real) && Number.isFinite(bin.imag)) {
    const scale = getScale(bin);
    return { real: bin.real * scale, imag: bin.imag * scale };
  }

  const amplitude = Number.isFinite(bin.amplitude) ? bin.amplitude : 0;
  const phase = Number.isFinite(bin.phase) ? bin.phase : 0;
  return {
    real: amplitude * Math.cos(phase),
    imag: amplitude * Math.sin(phase),
    freq: bin.freq ?? index,
  };
}

function createBin(source, index, componentReal, componentImag) {
  const freq = source?.freq ?? index;
  const oneSidedScale = getScale(source ?? { freq });
  const amplitude = Math.hypot(componentReal, componentImag);
  const phase = amplitude > PHASE_EPSILON
    ? Math.atan2(componentImag, componentReal)
    : 0;

  return {
    freq,
    amplitude,
    phase,
    real: componentReal / oneSidedScale,
    imag: componentImag / oneSidedScale,
    componentReal,
    componentImag,
    coefficientAmplitude: amplitude / oneSidedScale,
    oneSidedScale,
    isDC: source?.isDC ?? freq === 0,
    isNyquist: source?.isNyquist ?? false,
    sampleCount: source?.sampleCount,
  };
}

/**
 * Build a one-sided coefficient list containing an anti-wave only at the
 * selected spectrum bin. Calling with no arguments reads the central state.
 */
export function getCancellationBins(
  bins = state.freqBins,
  selectedIndex = state.selectedBinIndex,
  amplitude = state.cancelAmplitude,
  phaseDeg = state.cancelPhaseDeg,
) {
  if (!Array.isArray(bins)) {
    throw new TypeError('bins must be an array.');
  }

  const safeAmplitude = Number.isFinite(amplitude) ? Math.max(0, amplitude) : 0;
  const safePhase = Number.isFinite(phaseDeg) ? phaseDeg * RADIANS_PER_DEGREE : 0;

  return bins.map((source, index) => {
    if (index !== selectedIndex) {
      return createBin(source, index, 0, 0);
    }

    return createBin(
      source,
      index,
      safeAmplitude * Math.cos(safePhase),
      safeAmplitude * Math.sin(safePhase),
    );
  });
}

/** Add original and cancellation phasors bin by bin. */
export function getResidualBins(
  bins = state.freqBins,
  cancellationBins = getCancellationBins(bins),
) {
  if (!Array.isArray(bins) || !Array.isArray(cancellationBins)) {
    throw new TypeError('Original and cancellation bins must be arrays.');
  }

  return bins.map((source, index) => {
    const original = getComponent(source, index);
    const cancellation = getComponent(cancellationBins[index], index);

    return createBin(
      source,
      index,
      original.real + cancellation.real,
      original.imag + cancellation.imag,
    );
  });
}

/** Match the selected component's amplitude and rotate it by 180 degrees. */
export function autoMatch() {
  const selected = getSelectedBin();

  if (!selected) {
    return null;
  }

  state.cancelAmplitude = Number.isFinite(selected.amplitude)
    ? Math.max(0, selected.amplitude)
    : 0;
  state.cancelPhaseDeg = wrapDegrees(
    (Number.isFinite(selected.phase) ? selected.phase : 0) * DEGREES_PER_RADIAN
      + 180,
  );

  return {
    amplitude: state.cancelAmplitude,
    phaseDeg: state.cancelPhaseDeg,
  };
}

/** Clear the anti-wave controls without changing the selected frequency. */
export function resetCancellation() {
  state.cancelAmplitude = 0;
  state.cancelPhaseDeg = 0;

  return { amplitude: 0, phaseDeg: 0 };
}
