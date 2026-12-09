import * as THREE from 'three';

/**
 * Generates a 4-band painterly toon gradient map for MeshToonMaterial.
 */
export function createToonGradientMap() {
  const data = new Uint8Array([
    115, 115, 128, 255,
    172, 170, 178, 255,
    224, 222, 224, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Draws a single stylized fan-shaped Ginkgo leaf on a 2D canvas context.
 */
function drawGinkgoFan(ctx, x, y, size, angle, fillStyle, strokeStyle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  ctx.beginPath();
  ctx.moveTo(0, size * 0.25);
  ctx.quadraticCurveTo(-size * 0.72, -size * 0.15, -size * 0.56, -size * 0.72);
  ctx.quadraticCurveTo(-size * 0.28, -size * 0.96, -size * 0.04, -size * 0.68);
  ctx.lineTo(0, -size * 0.54);
  ctx.lineTo(size * 0.04, -size * 0.68);
  ctx.quadraticCurveTo(size * 0.28, -size * 0.96, size * 0.56, -size * 0.72);
  ctx.quadraticCurveTo(size * 0.72, -size * 0.15, 0, size * 0.25);
  ctx.closePath();

  ctx.fillStyle = fillStyle;
  ctx.fill();

  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = Math.max(1, size * 0.055);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Hand-painted Studio Ghibli style Ginkgo foliage cluster texture (alpha-masked).
 * White/warm-luminance base so vertex/instance colors tint it cleanly into gold, amber, or chartreuse.
 */
export function createFoliageClusterTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.5;

  // Deterministic PRNG so the foliage looks consistently lush
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Soft gouache under-wash inside cluster center for fullness
  const underGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, size * 0.37);
  underGrad.addColorStop(0, 'rgba(218, 206, 176, 0.95)');
  underGrad.addColorStop(0.68, 'rgba(210, 196, 168, 0.72)');
  underGrad.addColorStop(1, 'rgba(200, 188, 160, 0.0)');
  ctx.fillStyle = underGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.37, 0, Math.PI * 2);
  ctx.fill();

  // Layer 1: deeper shaded interior ginkgo fans
  for (let i = 0; i < 48; i++) {
    const r = Math.pow(rand(), 0.65) * size * 0.34;
    const theta = rand() * Math.PI * 2;
    const x = cx + Math.cos(theta) * r;
    const y = cy + Math.sin(theta) * r;
    const s = 34 + rand() * 34;
    const shade = Math.floor(175 + rand() * 35);
    drawGinkgoFan(
      ctx,
      x,
      y,
      s,
      theta + (rand() - 0.5) * 1.4,
      `rgba(${shade}, ${shade - 4}, ${shade - 18}, 0.96)`,
      `rgba(${shade - 38}, ${shade - 42}, ${shade - 52}, 0.35)`
    );
  }

  // Layer 2: mid-tone painterly ginkgo fans forming fluffy silhouette
  for (let i = 0; i < 62; i++) {
    const r = (0.15 + Math.pow(rand(), 0.6) * 0.31) * size;
    const theta = rand() * Math.PI * 2;
    const x = cx + Math.cos(theta) * r;
    const y = cy + Math.sin(theta) * r;
    const s = 30 + rand() * 32;
    const shade = Math.floor(215 + rand() * 35);
    drawGinkgoFan(
      ctx,
      x,
      y,
      s,
      theta + (rand() - 0.5) * 1.2,
      `rgba(${shade}, ${shade - 2}, ${shade - 10}, 0.98)`,
      `rgba(${shade - 45}, ${shade - 48}, ${shade - 58}, 0.25)`
    );
  }

  // Layer 3: bright upper-rim highlights (Ghibli top-lit gouache dabs)
  for (let i = 0; i < 34; i++) {
    const r = rand() * size * 0.33;
    const theta = rand() * Math.PI * 2;
    const x = cx + Math.cos(theta) * r;
    const y = cy - size * 0.06 + Math.sin(theta) * r * 0.85;
    const s = 24 + rand() * 26;
    drawGinkgoFan(
      ctx,
      x,
      y,
      s,
      theta + (rand() - 0.5),
      'rgba(255, 254, 246, 0.95)',
      null
    );
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Painterly dark bark texture with subtle vertical brush strokes & warm moss.
 */
export function createBarkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#43382e';
  ctx.fillRect(0, 0, 256, 512);

  let seed = 9182;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 240; i++) {
    const x = rand() * 256;
    const y = rand() * 512;
    const w = 3 + rand() * 9;
    const h = 40 + rand() * 140;
    const dark = rand() > 0.42;
    ctx.fillStyle = dark
      ? `rgba(38, 30, 24, ${0.22 + rand() * 0.35})`
      : `rgba(98, 86, 68, ${0.18 + rand() * 0.25})`;
    ctx.fillRect(x, y, w, h);
  }

  // Subtle greenish-ochre lichen dabs
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(116, 124, 84, ${0.12 + rand() * 0.16})`;
    ctx.beginPath();
    ctx.ellipse(rand() * 256, rand() * 512, 6 + rand() * 12, 10 + rand() * 24, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Painterly leaf-carpeted side walkway ground texture.
 */
export function createSidePathTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  // Damp earthy soil + warm brick-brown base
  ctx.fillStyle = '#6c5844';
  ctx.fillRect(0, 0, size, size);

  let seed = 7731;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Painterly soil / grass patches
  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 48;
    const isGrass = rand() > 0.68;
    ctx.fillStyle = isGrass
      ? `rgba(104, 118, 68, ${0.22 + rand() * 0.22})`
      : `rgba(88, 69, 52, ${0.25 + rand() * 0.25})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Abundant fallen golden ginkgo leaves carpeting the side path
  const palette = ['#f0c63a', '#e3a826', '#f7dc5c', '#c88d22', '#c8c43e', '#d6782a'];
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 6 + rand() * 9;
    const col = palette[Math.floor(rand() * palette.length)];
    drawGinkgoFan(ctx, x, y, s, rand() * Math.PI * 2, col, 'rgba(92, 62, 18, 0.25)');
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 18);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Japanese university building facade texture (warm sandstone with rhythmic windows).
 */
export function createBuildingFacadeTexture(variant = 'right') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Warm cream/sandstone wall
  ctx.fillStyle = variant === 'right' ? '#d8ccb4' : '#b8a588';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle painterly plaster variation
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,248,230,0.08)' : 'rgba(120,100,72,0.07)';
    ctx.fillRect((i * 73) % 512, (i * 131) % 512, 80, 60);
  }

  const cols = variant === 'right' ? 8 : 6;
  const rows = variant === 'right' ? 4 : 3;
  const padX = 20;
  const padY = 26;
  const cellW = (512 - padX * 2) / cols;
  const cellH = (512 - padY * 2) / rows;

  for (let r = 0; r < rows; r++) {
    // Horizontal concrete band
    ctx.fillStyle = 'rgba(130, 116, 94, 0.28)';
    ctx.fillRect(0, padY + r * cellH - 8, 512, 7);

    for (let c = 0; c < cols; c++) {
      const wx = padX + c * cellW + 8;
      const wy = padY + r * cellH + 10;
      const ww = cellW - 16;
      const wh = cellH - 26;

      // Recessed shadow frame
      ctx.fillStyle = '#756856';
      ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);

      // Window glass reflecting sky + warm interior
      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, '#5a6e7c');
      grad.addColorStop(0.55, '#3b4a56');
      grad.addColorStop(1, '#4c463c');
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);

      // Mullion cross
      ctx.fillStyle = 'rgba(220, 212, 198, 0.45)';
      ctx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
      ctx.fillRect(wx, wy + wh * 0.55, ww, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Japanese 25 km/h Speed Limit Sign texture.
 */
export function createSpeedSignTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  ctx.beginPath();
  ctx.arc(128, 128, 120, 0, Math.PI * 2);
  ctx.fillStyle = '#faf6ee';
  ctx.fill();
  ctx.lineWidth = 22;
  ctx.strokeStyle = '#c83c32';
  ctx.stroke();

  ctx.fillStyle = '#244b82';
  ctx.font = 'bold 110px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('25', 128, 134);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Japanese No Parking Sign texture.
 */
export function createNoParkingSignTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.fillStyle = '#2a568e';
  ctx.fill();
  ctx.lineWidth = 24;
  ctx.strokeStyle = '#c83c32';
  ctx.stroke();

  ctx.strokeStyle = '#c83c32';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(52, 52);
  ctx.lineTo(204, 204);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Campus "お願い Notice to Visitors" signboard texture (matching the uploaded photo).
 */
export function createNoticeBoardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Cream board background
  ctx.fillStyle = '#f6f2e8';
  ctx.fillRect(0, 0, 384, 512);

  // Orange header bar
  ctx.fillStyle = '#d95b26';
  ctx.fillRect(0, 0, 384, 62);

  ctx.fillStyle = '#fffaf0';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('お願い  Notice to Visitors', 18, 40);

  // Stylized campus map box
  ctx.fillStyle = '#e8e4d8';
  ctx.fillRect(22, 82, 340, 195);
  ctx.strokeStyle = '#b9b19f';
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 82, 340, 195);

  // Green campus lawn & golden ginkgo avenue stripe on map
  ctx.fillStyle = '#b9d1a0';
  ctx.fillRect(36, 98, 140, 160);
  ctx.fillRect(216, 98, 130, 160);
  ctx.fillStyle = '#f2c144';
  ctx.fillRect(182, 92, 26, 174);
  ctx.fillStyle = '#d46a4a';
  ctx.beginPath();
  ctx.arc(195, 224, 9, 0, Math.PI * 2);
  ctx.fill();

  // Stylized notice text lines
  ctx.fillStyle = '#4a4338';
  for (let i = 0; i < 6; i++) {
    const y = 308 + i * 28;
    ctx.beginPath();
    ctx.arc(34, y - 5, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(48, y - 9, 250 + ((i * 37) % 60), 8);
  }

  // Subtle green accent footer
  ctx.fillStyle = '#4b7a54';
  ctx.fillRect(22, 474, 340, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Fluffy hand-painted Studio Ghibli cumulus cloud puff texture.
 */
export function createCloudTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);

  const puffs = [
    [128, 136, 68],
    [82, 146, 50],
    [176, 148, 52],
    [104, 108, 48],
    [152, 112, 46],
    [128, 92, 38],
  ];

  puffs.forEach(([x, y, r]) => {
    const g = ctx.createRadialGradient(x - r * 0.2, y - r * 0.25, r * 0.1, x, y, r);
    g.addColorStop(0, 'rgba(255, 253, 248, 0.92)');
    g.addColorStop(0.65, 'rgba(244, 240, 232, 0.78)');
    g.addColorStop(1, 'rgba(224, 220, 214, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
