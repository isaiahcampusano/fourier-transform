# fourier-transform
what do noise cancelling headphones have to do with sine waves?

## Interactive visualizer

The handoff below is now implemented as a Vite + vanilla JavaScript app. It
turns each built-in signal into a one-sided Fourier spectrum, animates the
corresponding phasors, and lets you cancel one selected frequency manually or
with an exact 180-degree phase match.

**Live demo:** [isaiahcampusano.github.io/fourier-transform](https://isaiahcampusano.github.io/fourier-transform/)

```bash
npm install
npm run dev
```

Useful review commands:

```bash
npm test
npm run build
```

The implementation deliberately keeps the normalized complex DFT coefficient
`X[k]` separate from the real signal's one-sided amplitude. Positive-frequency
amplitudes are doubled (except DC and Nyquist), so a unit sine is displayed as
amplitude `1.0` and an equal opposite wave cancels it completely.

---

## Original implementation handoff

Perfect. Based on your answers, I’ve built a **rigorous, production‑ready handoff document** for Codex.  

Your choices lock in a **Vite + vanilla JS (modular)** app with:

- **3Blue1Brown–style epicycle view** (rotating phasors) that visually builds the original wave.
- **Live sliders** for amplitude and phase of a *cancellation* component—so you literally *see* how matching the exact frequency with inverted phase kills the wave.
- **Built‑in math signals** (sine, square, sawtooth, composite).
- **The full DFT formula** displayed, with **Real / Imaginary / Phase** parts dynamically highlighted and linked to UI elements.
- **Frequency‑isolation** (click a spectrum bar to isolate that component and tune its anti‑wave).

Below is the **complete handoff**. It’s structured like a technical specification. Codex can read this and generate every file with no further clarification.

---

# Handoff Document for Codex  
**Project:** `fourier-anc-visualizer`  
**Goal:** Interactive educational tool that connects Fourier decomposition to active noise cancellation.

---

## 1. Project Structure (Modular)

```
fourier-anc-visualizer/
├── index.html
├── package.json
├── vite.config.js
├── src/
│   ├── main.js               # App entry, orchestrates modules
│   ├── state.js              # Central reactive state
│   ├── waveforms.js          # Generate time‑domain signals
│   ├── dft.js                # DFT computation, coefficient extraction
│   ├── epicycleRenderer.js   # Canvas drawing: circles, phasors, sums
│   ├── spectrumRenderer.js   # Bar chart (frequency domain)
│   ├── ancController.js      # Cancellation signal generation & matching
│   ├── formulaUI.js          # Renders the DFT formula with highlights
│   └── uiBindings.js         # Binds sliders, click events, controls
└── public/
    └── favicon.ico (optional)
```

---

## 2. Dependencies (`package.json`)

```json
{
  "name": "fourier-anc-visualizer",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "devDependencies": {
    "vite": "^5.0.0"
  }
}
```

*No other libraries – everything is pure canvas & vanilla JS.*

---

## 3. HTML Structure (`index.html`)

A **dark‑themed, two‑column layout**:

- **Left column (60%)** – Epicycle canvas + DFT formula panel underneath.
- **Right column (40%)** – Spectrum bar chart + sliders + control buttons.

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Fourier · ANC Visualizer</title>
  <style>
    /* Provided in section 4 */
  </style>
</head>
<body>
  <div id="app">
    <header>
      <h1>🌀 Fourier & Noise Cancellation</h1>
      <p>Select a frequency bin → adjust the anti‑phase wave to cancel it</p>
    </header>

    <main>
      <!-- LEFT COLUMN -->
      <section id="left-col">
        <div id="canvas-wrapper">
          <canvas id="epicycleCanvas"></canvas>
        </div>
        <div id="formula-box">
          <!-- dynamically filled by formulaUI.js -->
        </div>
      </section>

      <!-- RIGHT COLUMN -->
      <section id="right-col">
        <div id="spectrum-wrapper">
          <canvas id="spectrumCanvas"></canvas>
        </div>

        <div id="controls">
          <div id="waveform-selector">
            <label>Input Signal</label>
            <select id="waveType">
              <option value="sine">Pure Sine</option>
              <option value="square">Square Wave</option>
              <option value="sawtooth">Sawtooth</option>
              <option value="composite" selected>Composite (3 tones)</option>
            </select>
          </div>

          <div id="frequency-info">
            <span>Selected bin: <strong id="selectedFreq">—</strong> Hz</span>
            <span>Amplitude: <strong id="origAmp">—</strong></span>
            <span>Phase: <strong id="origPhase">—</strong>°</span>
          </div>

          <div id="anc-sliders">
            <label>Cancellation Amplitude</label>
            <input type="range" id="cancelAmp" min="0" max="2" step="0.01" value="1" />
            <span id="cancelAmpVal">1.00</span>

            <label>Cancellation Phase (degrees)</label>
            <input type="range" id="cancelPhase" min="-180" max="180" step="1" value="0" />
            <span id="cancelPhaseVal">0°</span>

            <button id="autoMatchBtn">🎯 Auto‑match</button>
            <button id="resetBtn">⟲ Reset cancellation</button>
          </div>

          <div id="legend">
            <span><span class="dot original"></span> Original wave</span>
            <span><span class="dot cancel"></span> Anti‑wave</span>
            <span><span class="dot residual"></span> Residual (sum)</span>
          </div>
        </div>
      </section>
    </main>
  </div>

  <script type="module" src="/src/main.js"></script>
</body>
</html>
```

---

## 4. CSS (`inlined in <style>` or separate `style.css`)

Use a **dark background** (#0d1117), neon‑ish accent colors:

- Original wave / phasors: `#00d4ff` (cyan)
- Cancellation wave / phasors: `#ff6b6b` (coral red)
- Residual: `#51cf66` (green)
- Spectrum bars: gradient from cyan to magenta.

Provide a grid layout with `flex` or `grid`. Ensure canvases are responsive (width 100%, height auto). Give `#epicycleCanvas` a 16:9 aspect ratio. `#spectrumCanvas` height ~200px.

---

## 5. Central State (`src/state.js`)

Export a reactive state object (plain object – we’ll re‑render on changes).

```javascript
export const state = {
  // signal
  waveType: 'composite',    // 'sine' | 'square' | 'sawtooth' | 'composite'
  sampleRate: 60,           // number of samples per cycle (for DFT)
  numHarmonics: 8,          // number of Fourier coefficients to compute

  // time‑domain data (updated on each animation frame)
  time: 0,
  timeData: [],             // array of { t, value } for one full period

  // frequency‑domain data (computed by DFT)
  freqBins: [],             // array of { freq, amplitude, phase, real, imag }

  // ANC state
  selectedBinIndex: 0,      // index into freqBins
  cancelAmplitude: 1.0,
  cancelPhaseDeg: 0,        // in degrees

  // rendering flags
  showOriginal: true,
  showCancel: true,
  showResidual: true,
};
```

---

## 6. Waveform Generation (`src/waveforms.js`)

Export a function `generateWave(type, numSamples)` that returns an array of `{t, value}` for one full period (t from 0 to 2π).

- `sine`: `sin(t)`
- `square`: `sign(sin(t))`
- `sawtooth`: `(t / PI) - 1` (or `2*(t/PI) - 1`)
- `composite`: `0.5*sin(t) + 0.3*sin(2*t + 0.8) + 0.2*sin(3*t - 0.4)`  
  (use specific amplitudes/phases so that DFT gives clear distinct peaks).

Also export a helper `getValueAtTime(type, t)` for continuous real‑time animation (used by epicycle renderer).

---

## 7. DFT Computation (`src/dft.js`)

Implement **naive DFT** (O(N²)) because N ≤ 64 → fast enough.  

```javascript
export function computeDFT(timeData) {
  const N = timeData.length;
  const bins = [];
  for (let k = 0; k < state.numHarmonics; k++) {
    let real = 0, imag = 0;
    for (let n = 0; n < N; n++) {
      const theta = (2 * Math.PI * k * n) / N;
      real += timeData[n].value * Math.cos(theta);
      imag -= timeData[n].value * Math.sin(theta);
    }
    real /= N;
    imag /= N;
    const amplitude = Math.sqrt(real*real + imag*imag);
    const phase = Math.atan2(imag, real);
    bins.push({
      freq: k,          // normalized frequency (cycles per period)
      amplitude,
      phase,            // radians
      real,
      imag
    });
  }
  return bins;
}
```

**Important:** For the epicycle animation, we need the coefficients in complex form. The phase returned by `atan2(imag, real)` is the initial angle of the phasor. The circle radius is `amplitude`.

---

## 8. Epicycle Renderer (`src/epicycleRenderer.js`)

This is the **hero view**. It draws rotating circles (phasors) that sum to the original signal, plus optional cancellation and residual.

**Setup:**
- Canvas 2D context.
- Center of canvas = (cx, cy).
- Scale factor to fit the wave amplitude.

**Animation loop** (`draw(t)` called by `requestAnimationFrame`):

1. Clear canvas.
2. For each harmonic index `k` (0 … `numHarmonics-1`):
   - Get coefficient from `state.freqBins[k]`.
   - Compute current angle: `phase + k * t` (where t is the global time variable).
   - Draw a circle of radius = `amplitude` (scaled), centered at current endpoint.
   - Draw a line from the center of the circle to the next point on the circle.
   - Update the current endpoint by adding the rotating vector.
3. After all harmonics, the final endpoint is the **reconstructed signal** value at time `t`.
4. **Cancellation overlay:** repeat the same process but use the **cancellation coefficients** (see ancController). Draw these circles in red.
5. **Residual:** compute the vector sum of original + cancellation circles, draw in green.
6. Plot a small timeline at the bottom showing the original waveform, the cancellation wave, and the residual over the last period (optional but highly educational).

**Color coding:**  
- Original phasors: cyan with white outlines.  
- Cancellation phasors: red with dashed outlines.  
- Residual path: green dotted.

---

## 9. Spectrum Renderer (`src/spectrumRenderer.js`)

Draw a bar chart on the second canvas.

- X‑axis: frequency bins (0, 1, 2, …).
- Y‑axis: amplitude (normalized to max).
- **Interactive:** Click on a bar → set `state.selectedBinIndex = clicked index`. This triggers highlight and updates the sliders.

**Overlay:** For the selected bin, draw a vertical dashed line. Also overlay a red bar representing the cancellation amplitude (if active) on top of the original bar.

---

## 10. ANC Controller (`src/ancController.js`)

Manages the cancellation signal.

**Core logic:**
- Given a selected bin `i`, we have original `A`, `φ` (phase in radians).
- The cancellation signal for that bin is:  
  `A_cancel * cos( k*t + φ_cancel )` (using cosine to match DFT convention).  
- To perfectly cancel, we need `A_cancel = A` and `φ_cancel = φ + π` (or `φ - π`).
- The user controls `A_cancel` via slider `state.cancelAmplitude` and `φ_cancel` via `state.cancelPhaseDeg`.

**Auto‑match button:**
- Reads original amplitude and phase from `state.freqBins[selectedIndex]`.
- Sets `cancelAmplitude = amplitude`.
- Sets `cancelPhaseDeg = (phase * 180/PI + 180) % 360` (wrap to -180…180).

**Reset button:** sets `cancelAmplitude = 0`, `cancelPhaseDeg = 0`.

**Cancellation coefficients for epicycle drawing:**  
We need to compute the phasor for the cancellation signal at frequency `k`. Its real and imaginary parts are:
```
real_cancel = A_cancel * cos(φ_cancel)
imag_cancel = A_cancel * sin(φ_cancel)
```
These are used directly in the epicycle renderer to draw the red circles.

---

## 11. Formula UI (`src/formulaUI.js`)

Dynamically render the DFT formula inside `#formula-box`. Use HTML with colored spans.

**Formula display:**
```
X_k = Σ_{n=0}^{N-1} x_n · e^{-i 2π k n / N}
```
Below it, show the **current bin’s** values:

```
Real part:   [0.42]   ← color #00d4ff
Imag part:   [0.18]   ← color #ff6b6b
Magnitude:   [0.46]   ← white
Phase:       [23.1°]  ← color #ffd93d
```

These values update whenever the selected bin changes or the signal changes.

**Highlight mapping:**  
- The `Real` value is tied to the horizontal component of the phasor.  
- The `Imag` value is the vertical component.  
- The phase is `atan2(Imag, Real)`.  

Add a small visual indicator (e.g., a mini‑phasor diagram) next to the formula to show the Real/Imag axes.

---

## 12. UI Bindings (`src/uiBindings.js`)

Connect HTML elements to state and re‑render functions.

- `#waveType` → changes `state.waveType` → triggers full recompute (DFT + redraw).
- `#cancelAmp` → updates `state.cancelAmplitude` → triggers redraw (no need to recompute DFT).
- `#cancelPhase` → updates `state.cancelPhaseDeg` → redraw.
- `#autoMatchBtn` → calls `ancController.autoMatch()` → updates sliders → redraw.
- `#resetBtn` → resets cancellation → redraw.
- Click on spectrum bars → `state.selectedBinIndex = i` → update formula and sliders.

All state changes should call a central `updateUI()` function that refreshes formula, spectrum, epicycle, and slider values.

---

## 13. Main App (`src/main.js`)

Initialisation order:

1. Import all modules.
2. Set up canvas contexts and dimensions (handle resize).
3. Generate initial signal (composite) and compute DFT.
4. Set initial selected bin (e.g., the one with highest amplitude).
5. Bind UI events.
6. Start the animation loop:
   - Increment `state.time` by `deltaTime` (use a fixed step, e.g., 0.02).
   - Call `epicycleRenderer.draw(state.time)`.
   - Call `spectrumRenderer.draw()` (only if spectrum data changed, but we can redraw every frame for smooth highlights).
7. On any signal change (wave type), recompute DFT, update spectrum, and reset time to 0.

---

## 14. Detailed Pseudocode for Epicycle Drawing (Critical)

```javascript
function drawEpicycles(t, coefficients, cancelCoeffs) {
  const ctx = canvas.getContext('2d');
  const cx = canvas.width * 0.4;   // leave room for timeline
  const cy = canvas.height * 0.5;
  const scale = 80; // pixels per unit amplitude

  // --- Draw Original (cyan) ---
  let x = cx, y = cy;
  for (let k = 0; k < coefficients.length; k++) {
    const c = coefficients[k];
    const radius = c.amplitude * scale;
    const angle = c.phase + k * t;
    // draw circle
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.strokeStyle = 'rgba(0, 212, 255, 0.3)';
    ctx.stroke();
    // draw radius line
    const nextX = x + radius * Math.cos(angle);
    const nextY = y + radius * Math.sin(angle);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(nextX, nextY);
    ctx.strokeStyle = '#00d4ff';
    ctx.stroke();
    x = nextX;
    y = nextY;
  }
  // Mark final endpoint (original reconstructed value)
  drawDot(x, y, '#00d4ff', 6);

  // --- Draw Cancellation (red) using cancelCoeffs ---
  let cx2 = cx, cy2 = cy;
  for (let k = 0; k < cancelCoeffs.length; k++) {
    const c = cancelCoeffs[k];
    if (c.amplitude === 0) continue;
    const radius = c.amplitude * scale;
    const angle = c.phase + k * t;
    // draw dashed circle in red
    // draw radius line in red
    // update cx2, cy2
  }
  // Mark cancellation endpoint (red dot)

  // --- Draw Residual (green) = vector sum of original + cancellation ---
  // The residual at time t is simply: originalReconstructedValue + cancelReconstructedValue.
  // We can compute this by adding the final (x,y) positions.
  // Draw a green dot at (x + (cx2 - cx), y + (cy2 - cy))? 
  // Actually, cancellation coefficients are already the phasors for the anti‑wave.
  // The residual phasor for each bin is: original_phasor + cancel_phasor.
  // So compute residual coefficients: for each k, real_res = real_orig + real_cancel, imag_res = imag_orig + imag_cancel.
  // Then draw a third set of epicycles in green, starting from (cx,cy).
  // This is the most educational – show three independent epicycle chains.
}
```

**Important:** To avoid clutter, allow toggling visibility of each chain via checkboxes (add them in the UI). For performance, you can compute the residual coefficients once per frame.

---

## 15. Handling the "Frequency Isolation" Click

When a user clicks a spectrum bar:
- Identify the bin index.
- Set `selectedBinIndex`.
- Update the formula box to show that bin’s Real, Imag, Phase.
- Update the sliders' labels to reflect that bin’s original amplitude and phase.
- The **cancellation sliders now control only that bin** – the anti‑wave is generated *only* for that specific frequency.
- All other bins remain unchanged (i.e., they are not cancelled). This lets the user focus on one tone at a time, clearly seeing how its removal affects the total wave.

---

## 16. Edge Cases & UX Notes

- **Zero amplitude bins:** Disable sliders or show a message "No signal at this frequency".
- **Phase wrapping:** Display phase in `[-180, 180]` degrees.
- **Performance:** Use `requestAnimationFrame`; compute DFT only when wave type changes.
- **Resizing:** Add a `ResizeObserver` on the canvases to adjust `width`/`height` and redraw.
- **Initial state:** Set `waveType = 'composite'` so the user sees multiple peaks immediately. Set `selectedBinIndex` to the bin with largest amplitude (automatically).

---

## 17. Testing / Verification Checklist for Codex

- [ ] On load, composite wave shows 3 clear peaks in spectrum.
- [ ] Clicking a bar highlights it and updates the formula with correct Real/Imag/Phase.
- [ ] Moving "Cancellation Amplitude" to match original amplitude and "Cancellation Phase" to 180° (or auto‑match) makes the residual wave flat (green line becomes zero).
- [ ] The epicycle view shows rotating cyan circles; red circles appear when cancellation is active.
- [ ] Switching to "Pure Sine" shows only one peak; auto‑match cancels it completely.
- [ ] Square wave shows harmonics; selecting the fundamental and cancelling it visibly changes the residual waveform (removes the main bump).

---

## 18. Final Notes for Codex

- All canvas drawing must be **resolution‑independent** – use `devicePixelRatio` if needed, but for simplicity, just set canvas size to CSS size.
- The `time` variable in the epicycle loop should increase continuously. A speed of `0.02` rad per frame gives a smooth rotation.
- The formula in `formulaUI.js` should update reactively – use a simple `innerHTML` replacement.
- Comment every module clearly – this is an educational repo, so code readability is paramount.

---

This handoff document provides **everything** Codex needs: exact file structure, dependencies, UI layout, mathematical formulas, rendering algorithms, interaction logic, and styling direction.  

Execute it file by file, and the result will be a stunning, interactive Fourier + ANC playground.
