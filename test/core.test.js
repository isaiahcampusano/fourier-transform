import test from 'node:test';
import assert from 'node:assert/strict';

import { state } from '../src/state.js';
import { generateWave, getValueAtTime } from '../src/waveforms.js';
import {
  computeDFT,
  reconstructOneSided,
} from '../src/dft.js';
import {
  autoMatch,
  getCancellationBins,
  getResidualBins,
  resetCancellation,
  wrapDegrees,
} from '../src/ancController.js';

const TAU = Math.PI * 2;
const TOLERANCE = 1e-10;

function approximately(actual, expected, tolerance = TOLERANCE) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `Expected ${actual} to be within ${tolerance} of ${expected}`,
  );
}

test('waveform generation samples one period without duplicating its endpoint', () => {
  const samples = generateWave('sine', 8);

  assert.equal(samples.length, 8);
  assert.deepEqual(samples[0], { t: 0, value: 0 });
  approximately(samples.at(-1).t, (7 * TAU) / 8);
  approximately(getValueAtTime('sine', Math.PI / 2), 1);
  approximately(getValueAtTime('sawtooth', TAU), -1);
  assert.deepEqual(
    generateWave('square', 8).map(({ value }) => value),
    [1, 1, 1, 1, -1, -1, -1, -1],
  );
  assert.throws(() => generateWave('noise', 8), /Unknown waveform/);
});

test('normalized DFT exposes the physical one-sided amplitude and phase', () => {
  const bins = computeDFT(generateWave('sine', 64), 8);

  approximately(bins[1].real, 0);
  approximately(bins[1].imag, -0.5);
  approximately(bins[1].componentReal, 0);
  approximately(bins[1].componentImag, -1);
  approximately(bins[1].coefficientAmplitude, 0.5);
  approximately(bins[1].amplitude, 1);
  approximately(bins[1].phase, -Math.PI / 2);
  assert.equal(bins[1].oneSidedScale, 2);

  for (const bin of bins.slice(2)) {
    approximately(bin.amplitude, 0);
  }
});

test('cosine amplitude and phase survive the DFT convention', () => {
  const sampleCount = 72;
  const amplitude = 0.7;
  const phase = 0.35;
  const timeData = Array.from({ length: sampleCount }, (_, index) => {
    const t = (TAU * index) / sampleCount;
    return { t, value: amplitude * Math.cos(4 * t + phase) };
  });
  const bins = computeDFT(timeData, 8);

  approximately(bins[4].amplitude, amplitude);
  approximately(bins[4].phase, phase);
});

test('one-sided reconstruction handles DC and Nyquist without doubling them', () => {
  const sampleCount = 32;
  const timeData = Array.from({ length: sampleCount }, (_, index) => ({
    t: (TAU * index) / sampleCount,
    value: 2 + 0.75 * Math.cos(Math.PI * index),
  }));
  const bins = computeDFT(timeData, sampleCount / 2 + 1);

  approximately(bins[0].amplitude, 2);
  approximately(bins[sampleCount / 2].amplitude, 0.75);
  assert.equal(bins[0].oneSidedScale, 1);
  assert.equal(bins[sampleCount / 2].oneSidedScale, 1);

  for (let index = 0; index < sampleCount; index += 1) {
    approximately(
      reconstructOneSided(bins, (TAU * index) / sampleCount),
      timeData[index].value,
    );
  }
});

test('composite signal produces the three authored components', () => {
  const bins = computeDFT(generateWave('composite', 60), 8);

  approximately(bins[1].amplitude, 0.5);
  approximately(bins[2].amplitude, 0.3);
  approximately(bins[3].amplitude, 0.2);
  approximately(bins[1].phase, -Math.PI / 2);
  approximately(bins[2].phase, 0.8 - Math.PI / 2);
  approximately(bins[3].phase, -0.4 - Math.PI / 2);
});

test('degree wrapping uses the cancellation slider interval', () => {
  assert.equal(wrapDegrees(0), 0);
  assert.equal(wrapDegrees(180), -180);
  assert.equal(wrapDegrees(540), -180);
  assert.equal(wrapDegrees(-181), 179);
  assert.equal(wrapDegrees(725), 5);
});

test('auto-match nulls only the selected frequency and reset clears it', () => {
  const previous = {
    freqBins: state.freqBins,
    selectedBinIndex: state.selectedBinIndex,
    cancelAmplitude: state.cancelAmplitude,
    cancelPhaseDeg: state.cancelPhaseDeg,
  };

  try {
    state.freqBins = computeDFT(generateWave('composite', 60), 8);
    state.selectedBinIndex = 2;

    const match = autoMatch();
    approximately(match.amplitude, state.freqBins[2].amplitude);
    approximately(
      match.phaseDeg,
      wrapDegrees(state.freqBins[2].phase * 180 / Math.PI + 180),
    );

    const cancellation = getCancellationBins();
    const residual = getResidualBins(state.freqBins, cancellation);

    approximately(cancellation[2].amplitude, state.freqBins[2].amplitude);
    approximately(residual[2].amplitude, 0);
    approximately(residual[1].amplitude, state.freqBins[1].amplitude);
    approximately(residual[3].amplitude, state.freqBins[3].amplitude);

    for (let sample = 0; sample < 60; sample += 1) {
      const t = (TAU * sample) / 60;
      approximately(
        reconstructOneSided(residual, t),
        0.5 * Math.sin(t) + 0.2 * Math.sin(3 * t - 0.4),
      );
    }

    resetCancellation();
    assert.equal(state.cancelAmplitude, 0);
    assert.equal(state.cancelPhaseDeg, 0);
  } finally {
    Object.assign(state, previous);
  }
});

test('an imperfect opposite wave leaves exactly the amplitude mismatch', () => {
  const bins = computeDFT(generateWave('sine', 64), 8);
  const cancellation = getCancellationBins(bins, 1, 0.75, 90);
  const residual = getResidualBins(bins, cancellation);

  approximately(residual[1].amplitude, 0.25);
  cancellation.forEach((bin, index) => {
    approximately(bin.amplitude, index === 1 ? 0.75 : 0);
  });

  for (let sample = 0; sample < 64; sample += 1) {
    const t = (TAU * sample) / 64;
    approximately(reconstructOneSided(residual, t), 0.25 * Math.sin(t));
  }
});
