import { state } from './state.js';

const COLORS = {
  cyan: '#20dcff',
  coral: '#ff6f79',
  text: '#dff6fb',
  muted: '#6f8b96',
  grid: 'rgba(171, 218, 235, 0.10)',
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

function roundedBar(context, x, y, width, height, radius = 5) {
  const safeHeight = Math.max(0, height);
  const safeRadius = Math.min(radius, width / 2, safeHeight / 2);
  context.beginPath();
  context.roundRect(x, y, width, safeHeight, [safeRadius, safeRadius, 2, 2]);
}

/** Create the interactive, keyboard-accessible frequency spectrum. */
export function createSpectrumRenderer(canvas, { onSelect } = {}) {
  const context = canvas.getContext('2d');
  let hoverIndex = -1;
  let lastGeometry = null;

  function draw(bins = state.freqBins) {
    const { width, height, dpr } = resizeCanvas(canvas, context);
    context.save();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.restore();

    if (!bins.length || width <= 0 || height <= 0) {
      return;
    }

    const padding = { top: 24, right: 14, bottom: 35, left: 38 };
    const plotWidth = Math.max(1, width - padding.left - padding.right);
    const plotHeight = Math.max(1, height - padding.top - padding.bottom);
    const baseline = padding.top + plotHeight;
    const slotWidth = plotWidth / bins.length;
    const barWidth = Math.min(36, slotWidth * 0.58);
    const originalMax = Math.max(...bins.map((bin) => bin.amplitude || 0), 0.1);
    const scaleMax = Math.max(originalMax * 1.18, state.cancelAmplitude * 1.08, 0.1);

    lastGeometry = { padding, plotWidth, plotHeight, slotWidth, width, height };

    context.save();
    context.lineWidth = 1;
    context.font = '10px Inter, system-ui, sans-serif';
    context.textBaseline = 'middle';

    for (let step = 0; step <= 3; step += 1) {
      const fraction = step / 3;
      const y = baseline - plotHeight * fraction;
      context.beginPath();
      context.moveTo(padding.left, y + 0.5);
      context.lineTo(width - padding.right, y + 0.5);
      context.strokeStyle = COLORS.grid;
      context.stroke();

      context.fillStyle = COLORS.muted;
      context.textAlign = 'right';
      context.fillText((scaleMax * fraction).toFixed(1), padding.left - 8, y);
    }

    const selectedIndex = Math.min(state.selectedBinIndex, bins.length - 1);
    const selectedCenter = padding.left + slotWidth * (selectedIndex + 0.5);
    context.fillStyle = 'rgba(32, 220, 255, 0.045)';
    context.fillRect(selectedCenter - slotWidth / 2, padding.top, slotWidth, plotHeight);

    const gradient = context.createLinearGradient(0, padding.top, 0, baseline);
    gradient.addColorStop(0, '#d080ff');
    gradient.addColorStop(0.52, COLORS.cyan);
    gradient.addColorStop(1, '#0c7185');

    bins.forEach((bin, index) => {
      const centerX = padding.left + slotWidth * (index + 0.5);
      const barX = centerX - barWidth / 2;
      const barHeight = Math.max(1.5, (bin.amplitude / scaleMax) * plotHeight);
      const barY = baseline - barHeight;
      const isSelected = index === selectedIndex;
      const isHovered = index === hoverIndex;

      if (isHovered && !isSelected) {
        context.fillStyle = 'rgba(255, 255, 255, 0.025)';
        context.fillRect(centerX - slotWidth / 2, padding.top, slotWidth, plotHeight);
      }

      roundedBar(context, barX, barY, barWidth, barHeight);
      context.fillStyle = gradient;
      context.globalAlpha = isSelected ? 1 : 0.72;
      context.fill();
      context.globalAlpha = 1;

      if (isSelected) {
        const cancelHeight = Math.max(0, (state.cancelAmplitude / scaleMax) * plotHeight);
        if (cancelHeight > 0.5) {
          const cancelWidth = Math.max(5, barWidth * 0.42);
          roundedBar(
            context,
            centerX - cancelWidth / 2,
            baseline - cancelHeight,
            cancelWidth,
            cancelHeight,
            3,
          );
          context.fillStyle = COLORS.coral;
          context.globalAlpha = 0.88;
          context.fill();
          context.globalAlpha = 1;
        }
      }

      context.fillStyle = isSelected ? COLORS.cyan : COLORS.muted;
      context.font = `${isSelected ? 700 : 560} 10px Inter, system-ui, sans-serif`;
      context.textAlign = 'center';
      context.fillText(String(bin.freq), centerX, baseline + 17);
    });

    context.save();
    context.setLineDash([4, 5]);
    context.strokeStyle = 'rgba(32, 220, 255, 0.7)';
    context.beginPath();
    context.moveTo(selectedCenter + 0.5, padding.top);
    context.lineTo(selectedCenter + 0.5, baseline);
    context.stroke();
    context.restore();

    context.fillStyle = COLORS.muted;
    context.font = '600 9px Inter, system-ui, sans-serif';
    context.textAlign = 'right';
    context.fillText('AMPLITUDE', width - padding.right, 11);

    if (hoverIndex >= 0 && hoverIndex < bins.length) {
      const bin = bins[hoverIndex];
      const centerX = padding.left + slotWidth * (hoverIndex + 0.5);
      const label = `k ${bin.freq}  ·  ${bin.amplitude.toFixed(3)}`;
      context.font = '650 10px Inter, system-ui, sans-serif';
      const tooltipWidth = context.measureText(label).width + 18;
      const tooltipX = Math.max(6, Math.min(width - tooltipWidth - 6, centerX - tooltipWidth / 2));
      const tooltipY = padding.top + 5;
      context.fillStyle = 'rgba(7, 20, 27, 0.94)';
      context.beginPath();
      context.roundRect(tooltipX, tooltipY, tooltipWidth, 24, 7);
      context.fill();
      context.strokeStyle = 'rgba(171, 218, 235, 0.18)';
      context.stroke();
      context.fillStyle = COLORS.text;
      context.textAlign = 'center';
      context.fillText(label, tooltipX + tooltipWidth / 2, tooltipY + 12);
    }

    context.restore();
    canvas.setAttribute(
      'aria-label',
      `Frequency spectrum. Bin ${bins[selectedIndex].freq} selected with amplitude ${bins[selectedIndex].amplitude.toFixed(3)}. Use left and right arrow keys to change bins.`,
    );
  }

  function indexFromPointer(event) {
    if (!lastGeometry || !state.freqBins.length) {
      return -1;
    }

    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const { padding, plotHeight, slotWidth } = lastGeometry;

    if (
      x < padding.left
      || x > lastGeometry.width - padding.right
      || y < padding.top
      || y > padding.top + plotHeight
    ) {
      return -1;
    }

    return Math.min(
      state.freqBins.length - 1,
      Math.max(0, Math.floor((x - padding.left) / slotWidth)),
    );
  }

  function handlePointerMove(event) {
    const nextHover = indexFromPointer(event);
    if (nextHover !== hoverIndex) {
      hoverIndex = nextHover;
      canvas.style.cursor = hoverIndex >= 0 ? 'pointer' : 'default';
      draw();
    }
  }

  function handlePointerLeave() {
    if (hoverIndex !== -1) {
      hoverIndex = -1;
      canvas.style.cursor = 'default';
      draw();
    }
  }

  function handleClick(event) {
    const index = indexFromPointer(event);
    if (index >= 0) {
      onSelect?.(index);
    }
  }

  function handleKeydown(event) {
    if (!state.freqBins.length) return;

    let nextIndex = state.selectedBinIndex;
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      nextIndex = Math.min(state.freqBins.length - 1, nextIndex + 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      nextIndex = Math.max(0, nextIndex - 1);
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = state.freqBins.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    onSelect?.(nextIndex);
  }

  canvas.addEventListener('pointermove', handlePointerMove);
  canvas.addEventListener('pointerleave', handlePointerLeave);
  canvas.addEventListener('click', handleClick);
  canvas.addEventListener('keydown', handleKeydown);

  const resizeObserver = new ResizeObserver(() => draw());
  resizeObserver.observe(canvas);

  return {
    draw,
    destroy() {
      resizeObserver.disconnect();
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerleave', handlePointerLeave);
      canvas.removeEventListener('click', handleClick);
      canvas.removeEventListener('keydown', handleKeydown);
    },
  };
}
