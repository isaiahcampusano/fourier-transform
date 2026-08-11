import { reconstructOneSided } from './dft.js';
import { state } from './state.js';

const TAU = Math.PI * 2;
const COLORS = {
  original: '#20dcff',
  cancel: '#ff6f79',
  residual: '#65e68b',
  text: '#dff6fb',
  muted: '#6d8993',
  grid: 'rgba(171, 218, 235, 0.08)',
  axis: 'rgba(171, 218, 235, 0.17)',
};

function resizeCanvas(canvas, context) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pixelWidth = Math.max(1, Math.round(rect.width * dpr));
  const pixelHeight = Math.max(1, Math.round(rect.height * dpr));

  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }

  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { width: rect.width, height: rect.height, dpr };
}

function chainAmplitude(bins) {
  return bins.reduce((sum, bin) => sum + Math.max(0, bin.amplitude || 0), 0);
}

function drawGrid(context, width, height, splitY) {
  context.save();
  context.lineWidth = 1;
  context.strokeStyle = COLORS.grid;

  const spacing = width < 540 ? 34 : 46;
  for (let x = spacing; x < width; x += spacing) {
    context.beginPath();
    context.moveTo(Math.round(x) + 0.5, 0);
    context.lineTo(Math.round(x) + 0.5, height);
    context.stroke();
  }

  for (let y = spacing; y < height; y += spacing) {
    context.beginPath();
    context.moveTo(0, Math.round(y) + 0.5);
    context.lineTo(width, Math.round(y) + 0.5);
    context.stroke();
  }

  context.strokeStyle = 'rgba(171, 218, 235, 0.13)';
  context.beginPath();
  context.moveTo(0, splitY + 0.5);
  context.lineTo(width, splitY + 0.5);
  context.stroke();
  context.restore();
}

function drawComplexAxes(context, origin, bounds) {
  context.save();
  context.lineWidth = 1;
  context.strokeStyle = COLORS.axis;
  context.setLineDash([3, 6]);

  context.beginPath();
  context.moveTo(bounds.left, origin.y + 0.5);
  context.lineTo(bounds.right, origin.y + 0.5);
  context.stroke();

  context.beginPath();
  context.moveTo(origin.x + 0.5, bounds.top);
  context.lineTo(origin.x + 0.5, bounds.bottom);
  context.stroke();
  context.setLineDash([]);

  context.fillStyle = COLORS.muted;
  context.font = '600 9px Inter, system-ui, sans-serif';
  context.textAlign = 'right';
  context.fillText('REAL', bounds.right, origin.y - 8);
  context.textAlign = 'left';
  context.fillText('IMAGINARY', origin.x + 9, bounds.top + 11);
  context.restore();
}

function drawChain(context, bins, time, origin, scale, style) {
  let x = origin.x;
  let y = origin.y;

  context.save();
  context.lineCap = 'round';
  context.lineJoin = 'round';

  bins.forEach((bin) => {
    const radius = Math.max(0, bin.amplitude || 0) * scale;
    const phase = Number.isFinite(bin.phase) ? bin.phase : 0;
    const angle = phase + bin.freq * time;
    const nextX = x + radius * Math.cos(angle);
    const nextY = y - radius * Math.sin(angle);

    if (radius > 0.45) {
      context.save();
      context.setLineDash(style.circleDash ?? []);
      context.strokeStyle = style.circle;
      context.lineWidth = style.circleWidth ?? 1;
      context.beginPath();
      context.arc(x, y, radius, 0, TAU);
      context.stroke();
      context.restore();

      context.save();
      context.setLineDash(style.vectorDash ?? []);
      context.strokeStyle = style.vector;
      context.lineWidth = style.vectorWidth ?? 1.7;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(nextX, nextY);
      context.stroke();
      context.restore();

      context.fillStyle = style.joint;
      context.beginPath();
      context.arc(x, y, 1.9, 0, TAU);
      context.fill();
    }

    x = nextX;
    y = nextY;
  });

  if (bins.some((bin) => (bin.amplitude || 0) > 1e-8)) {
    context.shadowColor = style.glow;
    context.shadowBlur = 12;
    context.fillStyle = style.dot;
    context.beginPath();
    context.arc(x, y, style.dotRadius ?? 3.6, 0, TAU);
    context.fill();
    context.shadowBlur = 0;
  }

  context.restore();
  return { x, y };
}

function drawProjection(context, endpoint, origin, color) {
  context.save();
  context.setLineDash([3, 5]);
  context.strokeStyle = color;
  context.globalAlpha = 0.35;
  context.beginPath();
  context.moveTo(endpoint.x, endpoint.y);
  context.lineTo(endpoint.x, origin.y);
  context.stroke();
  context.setLineDash([]);
  context.globalAlpha = 0.8;
  context.fillStyle = color;
  context.beginPath();
  context.arc(endpoint.x, origin.y, 2.4, 0, TAU);
  context.fill();
  context.restore();
}

function sampleTrace(bins, time, sampleCount = 180) {
  return Array.from({ length: sampleCount }, (_, index) => {
    const phase = time - TAU + (TAU * index) / (sampleCount - 1);
    return reconstructOneSided(bins, phase);
  });
}

function traceMax(...traces) {
  return Math.max(
    0.1,
    ...traces.flatMap((trace) => trace.map((value) => Math.abs(value))),
  );
}

function drawWaveTrace(context, trace, bounds, scale, color, options = {}) {
  if (!trace.length) return;

  context.save();
  context.strokeStyle = color;
  context.lineWidth = options.width ?? 1.65;
  context.globalAlpha = options.alpha ?? 0.9;
  context.setLineDash(options.dash ?? []);
  context.lineJoin = 'round';
  context.beginPath();

  trace.forEach((value, index) => {
    const x = bounds.left + (index / (trace.length - 1)) * (bounds.right - bounds.left);
    const y = bounds.centerY - value * scale;
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  });

  context.stroke();
  context.setLineDash([]);
  const latestY = bounds.centerY - trace.at(-1) * scale;
  context.globalAlpha = 1;
  context.fillStyle = color;
  context.beginPath();
  context.arc(bounds.right, latestY, 2.6, 0, TAU);
  context.fill();
  context.restore();
}

function drawTimeline(context, width, height, splitY, original, cancellation, residual) {
  const narrow = width < 540;
  const bounds = {
    left: narrow ? 24 : 54,
    right: width - (narrow ? 18 : 30),
    top: splitY + 20,
    bottom: height - 28,
  };
  bounds.centerY = (bounds.top + bounds.bottom) / 2;

  const originalTrace = sampleTrace(original, state.time);
  const cancelTrace = sampleTrace(cancellation, state.time);
  const residualTrace = sampleTrace(residual, state.time);
  const maxValue = traceMax(originalTrace, cancelTrace, residualTrace);
  const scale = Math.max(1, (bounds.bottom - bounds.top) * 0.42 / maxValue);

  context.save();
  context.strokeStyle = COLORS.axis;
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(bounds.left, bounds.centerY + 0.5);
  context.lineTo(bounds.right, bounds.centerY + 0.5);
  context.stroke();

  context.fillStyle = COLORS.muted;
  context.font = '600 9px Inter, system-ui, sans-serif';
  context.textAlign = 'left';
  context.fillText('WAVEFORM', bounds.left, splitY + 11);
  context.textAlign = 'right';
  context.fillText('NOW', bounds.right, splitY + 11);

  context.setLineDash([3, 5]);
  context.strokeStyle = 'rgba(171, 218, 235, 0.13)';
  context.beginPath();
  context.moveTo(bounds.right + 0.5, bounds.top);
  context.lineTo(bounds.right + 0.5, bounds.bottom);
  context.stroke();
  context.setLineDash([]);
  context.restore();

  if (state.showOriginal) {
    drawWaveTrace(context, originalTrace, bounds, scale, COLORS.original, { alpha: 0.76 });
  }
  if (state.showCancel && state.cancelAmplitude > 1e-8) {
    drawWaveTrace(context, cancelTrace, bounds, scale, COLORS.cancel, { dash: [5, 4], alpha: 0.8 });
  }
  if (state.showResidual) {
    drawWaveTrace(context, residualTrace, bounds, scale, COLORS.residual, { width: 2.2, alpha: 0.95 });
  }
}

/** Draw original, anti-wave, and residual phasor chains plus their time traces. */
export function createEpicycleRenderer(canvas) {
  const context = canvas.getContext('2d');
  let lastTime = state.time;
  let lastOriginal = state.freqBins;
  let lastCancellation = [];
  let lastResidual = state.freqBins;

  function draw(
    time = state.time,
    original = state.freqBins,
    cancellation = [],
    residual = original,
  ) {
    lastTime = time;
    lastOriginal = original;
    lastCancellation = cancellation;
    lastResidual = residual;
    const { width, height } = resizeCanvas(canvas, context);
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.restore();

    if (!original.length || width <= 0 || height <= 0) return;

    const splitY = Math.round(height * (width < 540 ? 0.61 : 0.63));
    const topBounds = {
      left: 18,
      right: width - 18,
      top: 17,
      bottom: splitY - 14,
    };
    const origin = {
      x: width * (width < 540 ? 0.5 : 0.42),
      y: topBounds.top + (topBounds.bottom - topBounds.top) * 0.54,
    };
    const largestChain = Math.max(
      chainAmplitude(original),
      chainAmplitude(cancellation),
      chainAmplitude(residual),
      0.1,
    );
    const availableRadius = Math.min(
      (topBounds.right - topBounds.left) * (width < 540 ? 0.34 : 0.28),
      (topBounds.bottom - topBounds.top) * 0.39,
    );
    const scale = availableRadius / largestChain;

    drawGrid(context, width, height, splitY);
    drawComplexAxes(context, origin, topBounds);

    if (state.showResidual) {
      drawChain(context, residual, time, origin, scale, {
        circle: 'rgba(101, 230, 139, 0.13)',
        vector: 'rgba(101, 230, 139, 0.72)',
        joint: 'rgba(101, 230, 139, 0.65)',
        dot: COLORS.residual,
        glow: COLORS.residual,
        circleDash: [2, 5],
        vectorDash: [2, 4],
        vectorWidth: 1.5,
        dotRadius: 4,
      });
    }

    let originalEndpoint = null;
    if (state.showOriginal) {
      originalEndpoint = drawChain(context, original, time, origin, scale, {
        circle: 'rgba(32, 220, 255, 0.21)',
        vector: COLORS.original,
        joint: 'rgba(223, 246, 251, 0.72)',
        dot: COLORS.original,
        glow: COLORS.original,
        vectorWidth: 1.8,
      });
      drawProjection(context, originalEndpoint, origin, COLORS.original);
    }

    if (state.showCancel && state.cancelAmplitude > 1e-8) {
      drawChain(context, cancellation, time, origin, scale, {
        circle: 'rgba(255, 111, 121, 0.28)',
        vector: COLORS.cancel,
        joint: 'rgba(255, 187, 192, 0.74)',
        dot: COLORS.cancel,
        glow: COLORS.cancel,
        circleDash: [6, 5],
        vectorDash: [5, 3],
        vectorWidth: 1.8,
      });
    }

    context.save();
    context.fillStyle = COLORS.text;
    context.font = '650 10px Inter, system-ui, sans-serif';
    context.textAlign = 'left';
    context.fillText(`k = ${state.selectedBinIndex} selected`, topBounds.left + 6, topBounds.top + 9);
    context.fillStyle = COLORS.muted;
    context.font = '500 9px Inter, system-ui, sans-serif';
    context.fillText('The endpoint’s real-axis shadow is the signal value.', topBounds.left + 6, topBounds.top + 25);
    context.restore();

    state.time = time;
    drawTimeline(context, width, height, splitY, original, cancellation, residual);
  }

  const resizeObserver = new ResizeObserver(() => {
    draw(lastTime, lastOriginal, lastCancellation, lastResidual);
  });
  resizeObserver.observe(canvas);

  return {
    draw,
    destroy() {
      resizeObserver.disconnect();
    },
  };
}
