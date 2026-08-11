const TAU = Math.PI * 2;

export const WAVE_TYPES = Object.freeze([
  'sine',
  'square',
  'sawtooth',
  'composite',
]);

function assertWaveType(type) {
  if (!WAVE_TYPES.includes(type)) {
    throw new RangeError(
      `Unknown waveform "${type}". Expected one of: ${WAVE_TYPES.join(', ')}.`,
    );
  }
}

function wrapRadians(t) {
  return ((t % TAU) + TAU) % TAU;
}

/**
 * Evaluate one of the built-in periodic signals at an angle in radians.
 */
export function getValueAtTime(type, t) {
  assertWaveType(type);

  if (!Number.isFinite(t)) {
    throw new TypeError('Waveform time must be a finite number.');
  }

  switch (type) {
    case 'sine':
      return Math.sin(t);

    case 'square':
      // Choose the right-hand value at each discontinuity. Reducing the angle
      // first keeps the result strictly ±1 and gives even sample grids equal
      // positive and negative halves (and therefore no accidental DC bias).
      return wrapRadians(t) < Math.PI ? 1 : -1;

    case 'sawtooth':
      return wrapRadians(t) / Math.PI - 1;

    case 'composite':
      return (
        0.5 * Math.sin(t)
        + 0.3 * Math.sin(2 * t + 0.8)
        + 0.2 * Math.sin(3 * t - 0.4)
      );

    default:
      // assertWaveType makes this unreachable, but keeping the branch explicit
      // makes additions to WAVE_TYPES safer.
      throw new RangeError(`Unsupported waveform: ${type}`);
  }
}

/**
 * Sample one complete period without duplicating the endpoint at 2π.
 */
export function generateWave(type, numSamples) {
  assertWaveType(type);

  if (!Number.isInteger(numSamples) || numSamples <= 0) {
    throw new RangeError('numSamples must be a positive integer.');
  }

  return Array.from({ length: numSamples }, (_, index) => {
    const t = (TAU * index) / numSamples;
    return { t, value: getValueAtTime(type, t) };
  });
}
