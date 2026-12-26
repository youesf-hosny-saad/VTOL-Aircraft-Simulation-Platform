import * as THREE from 'three';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finalize(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Fine 2x2 twill carbon weave */
export function createCarbonWeaveTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#20252c';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let x = 0; x < 128; x += 8) {
      const even = ((x + y) / 8) % 2 === 0;
      const g = ctx.createLinearGradient(x, y, x + (even ? 8 : 0), y + (even ? 0 : 8));
      g.addColorStop(0, even ? '#3b434e' : '#1a1f25');
      g.addColorStop(0.5, even ? '#4a5360' : '#262c34');
      g.addColorStop(1, even ? '#323943' : '#181c22');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, 7.5, 7.5);
    }
  }
  const tex = finalize(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

/**
 * Livery for LatheGeometry fuselages.
 * u (texture X) wraps around circumference: 0 = starboard side, 0.25 = belly, 0.5 = port side, 0.75 = top.
 * v (texture Y) runs along the fuselage (bottom of image = tail, top = nose).
 */
export function createLiveryTexture(accent: string, secondary: string): THREE.CanvasTexture {
  const W = 1024;
  const H = 512;
  const [c, ctx] = makeCanvas(W, H);

  ctx.fillStyle = '#f3f5f7';
  ctx.fillRect(0, 0, W, H);

  // Belly grey gradient
  const belly = ctx.createLinearGradient(0.1 * W, 0, 0.4 * W, 0);
  belly.addColorStop(0, 'rgba(196,204,214,0)');
  belly.addColorStop(0.5, 'rgba(170,180,194,0.9)');
  belly.addColorStop(1, 'rgba(196,204,214,0)');
  ctx.fillStyle = belly;
  ctx.fillRect(0.1 * W, 0, 0.3 * W, H);

  // Cheatlines on both sides (slightly above side centerline)
  const stripe = (u0: number, u1: number, col: string) => {
    ctx.fillStyle = col;
    ctx.fillRect(u0 * W, 0, (u1 - u0) * W, H);
  };
  stripe(0.53, 0.565, accent);
  stripe(0.572, 0.58, secondary);
  stripe(0.935, 0.97, accent);
  stripe(0.92, 0.928, secondary);

  // Circumferential panel seams + rivet rows
  ctx.strokeStyle = 'rgba(80,96,118,0.32)';
  ctx.lineWidth = 1.3;
  for (let y = 36; y < H; y += 56) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
    ctx.fillStyle = 'rgba(80,96,118,0.28)';
    for (let x = 4; x < W; x += 11) ctx.fillRect(x, y + 4, 1.5, 1.5);
  }
  // Longitudinal seams
  for (const u of [0.125, 0.375, 0.68, 0.82]) {
    ctx.beginPath();
    ctx.moveTo(u * W, 0);
    ctx.lineTo(u * W, H);
    ctx.stroke();
  }

  // Access hatches
  ctx.strokeStyle = 'rgba(70,86,108,0.45)';
  ctx.lineWidth = 1.5;
  const hatch = (u: number, v: number, w: number, h: number) => {
    ctx.strokeRect(u * W, (1 - v) * H, w, h);
  };
  hatch(0.03, 0.55, 46, 34);
  hatch(0.47, 0.55, 46, 34);
  hatch(0.22, 0.4, 60, 40);
  hatch(0.72, 0.35, 40, 50);

  // Warning stencil chevrons near tail on both sides
  ctx.fillStyle = 'rgba(220,38,38,0.7)';
  for (const u of [0.5, 0.95]) {
    for (let k = 0; k < 3; k++) {
      ctx.fillRect(u * W - 8, H - 70 - k * 10, 18, 4);
    }
  }

  const tex = finalize(c);
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/** Light-grey streaked asphalt runway section: X = along runway, Y = across. */
export function createRunwayTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 256;
  const [c, ctx] = makeCanvas(W, H);

  const base = ctx.createLinearGradient(0, 0, 0, H);
  base.addColorStop(0, '#7b8592');
  base.addColorStop(0.5, '#86909c');
  base.addColorStop(1, '#7b8592');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  // Rubber / weathering streaks along runway direction
  for (let i = 0; i < 2800; i++) {
    const x = Math.random() * W;
    const y = 20 + Math.random() * (H - 40);
    const len = 8 + Math.random() * 46;
    const light = Math.random() > 0.45;
    ctx.fillStyle = light
      ? `rgba(235,240,246,${0.05 + Math.random() * 0.12})`
      : `rgba(40,48,60,${0.05 + Math.random() * 0.1})`;
    ctx.fillRect(x, y, len, 1);
  }

  // Edge lines
  ctx.fillStyle = '#f5f7f9';
  ctx.fillRect(0, 10, W, 8);
  ctx.fillRect(0, H - 18, W, 8);

  // Centerline dash
  ctx.fillRect(80, H / 2 - 5, 380, 10);

  const tex = finalize(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Yellow ring + white "H" helipad decal (transparent). */
export function createHelipadTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  ctx.strokeStyle = '#ecc766';
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.arc(256, 256, 205, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f7f8fa';
  ctx.fillRect(160, 130, 46, 252);
  ctx.fillRect(306, 130, 46, 252);
  ctx.fillRect(160, 233, 192, 46);

  return finalize(c);
}

/** Threshold piano-key markings (transparent). */
export function createThresholdTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 256);
  ctx.clearRect(0, 0, 512, 256);
  ctx.fillStyle = '#f3f5f7';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(40, 34 + i * 20, 420, 11);
    ctx.fillRect(40, 146 + i * 20, 420, 11);
  }
  return finalize(c);
}

/** Soft radial glow for navigation lights. */
export function createGlowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return finalize(c);
}
