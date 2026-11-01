const CELL = 4;
const DAMPING = 0.975;
// Squared wave speed in cells per frame; must stay at or below 0.5 to remain stable.
const SPEED = 0.25;
const RADIUS = 3;
const PUSH = 4;
const GAIN = 9;
const SETTLED = 0.3;

export function attachRipple(el: HTMLElement, mapImage: SVGFEImageElement) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  let cols = 0;
  let rows = 0;
  let cur = new Float32Array(0);
  let prev = new Float32Array(0);
  let image: ImageData;
  let frame = 0;
  let last: { x: number; y: number } | null = null;

  function resize() {
    const { width, height } = el.getBoundingClientRect();
    const c = Math.max(3, Math.ceil(width / CELL));
    const r = Math.max(3, Math.ceil(height / CELL));
    mapImage.setAttribute('width', String(width));
    mapImage.setAttribute('height', String(height));
    if (c === cols && r === rows) return;
    cols = canvas.width = c;
    rows = canvas.height = r;
    cur = new Float32Array(cols * rows);
    prev = new Float32Array(cols * rows);
    image = ctx.createImageData(cols, rows);
  }

  function disturb(x: number, y: number, amount: number) {
    const cx = Math.round(x / CELL);
    const cy = Math.round(y / CELL);
    for (let dy = -RADIUS; dy <= RADIUS; dy++) {
      for (let dx = -RADIUS; dx <= RADIUS; dx++) {
        const px = cx + dx;
        const py = cy + dy;
        const falloff = 1 - Math.hypot(dx, dy) / (RADIUS + 1);
        if (falloff > 0 && px > 0 && py > 0 && px < cols - 1 && py < rows - 1) {
          cur[py * cols + px] += amount * falloff;
        }
      }
    }
  }

  function step() {
    let energy = 0;
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const i = y * cols + x;
        const laplacian = cur[i - 1] + cur[i + 1] + cur[i - cols] + cur[i + cols] - 4 * cur[i];
        const h = (2 * cur[i] - prev[i] + SPEED * laplacian) * DAMPING;
        prev[i] = h;
        energy = Math.max(energy, Math.abs(h));
      }
    }
    [cur, prev] = [prev, cur];
    return energy;
  }

  function paint() {
    const data = image.data;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const gx = x > 0 && x < cols - 1 ? cur[i + 1] - cur[i - 1] : 0;
        const gy = y > 0 && y < rows - 1 ? cur[i + cols] - cur[i - cols] : 0;
        const o = i * 4;
        data[o] = 128 + gx * GAIN;
        data[o + 1] = 128 + gy * GAIN;
        data[o + 2] = 128;
        data[o + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    mapImage.setAttribute('href', canvas.toDataURL());
  }

  function tick() {
    const energy = step();
    paint();
    if (energy < SETTLED) {
      el.classList.remove('rippling');
      cur.fill(0);
      prev.fill(0);
      frame = 0;
      return;
    }
    frame = requestAnimationFrame(tick);
  }

  el.addEventListener('pointerenter', () => {
    if (reducedMotion.matches) return;
    resize();
  });

  el.addEventListener('pointermove', e => {
    if (reducedMotion.matches || !cols) return;
    const box = el.getBoundingClientRect();
    const point = { x: e.clientX - box.left, y: e.clientY - box.top };
    const from = last ?? point;
    const distance = Math.hypot(point.x - from.x, point.y - from.y);
    const steps = Math.max(1, Math.ceil(distance / CELL));
    const amount = Math.min(PUSH, 1 + distance * 0.3);
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      disturb(from.x + (point.x - from.x) * t, from.y + (point.y - from.y) * t, amount / Math.sqrt(steps));
    }
    last = point;

    el.classList.add('rippling');
    if (!frame) frame = requestAnimationFrame(tick);
  });

  el.addEventListener('pointerleave', () => {
    last = null;
  });
}
