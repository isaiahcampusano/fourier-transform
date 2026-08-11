/**
 * Shared application state.
 *
 * The app is deliberately small enough that a plain object is easier to teach
 * from than a state-management dependency. UI bindings mutate these values and
 * then ask the renderers to draw again.
 */
export const state = {
  // Source signal
  waveType: 'composite',
  sampleRate: 60,
  numHarmonics: 8,

  // Time-domain and frequency-domain data
  time: 0,
  timeData: [],
  freqBins: [],

  // Active-noise-cancellation controls
  selectedBinIndex: 0,
  cancelAmplitude: 1,
  cancelPhaseDeg: 0,

  // Renderer visibility
  showOriginal: true,
  showCancel: true,
  showResidual: true,
};

export default state;
