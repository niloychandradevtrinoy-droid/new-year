// Shared math / noise helpers
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iy) {
  let h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return (a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy) * 2 - 1;
}

export function fbm(x, y, oct = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise(x * f, y * f);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
export const damp = (k, dt) => 1 - Math.exp(-k * dt);

// Radial glow texture used by sprites / particles
export function makeGlowTexture(THREE, inner = "rgba(255,255,255,1)", mid = "rgba(255,220,150,0.35)") {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.18, inner);
  grd.addColorStop(0.42, mid);
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Sample pixel points from canvas-rendered text (for firefly / firework formations)
export function sampleTextPoints(text, count, rand, font = "bold 150px Georgia, serif") {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 200;
  const g = c.getContext("2d");
  g.fillStyle = "#fff";
  g.font = font;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 320, 105);
  const data = g.getImageData(0, 0, c.width, c.height).data;
  const pts = [];
  for (let y = 0; y < c.height; y += 2) {
    for (let x = 0; x < c.width; x += 2) {
      if (data[(y * c.width + x) * 4 + 3] > 140) pts.push([(x - 320) / 320, -(y - 100) / 320]);
    }
  }
  const out = [];
  for (let i = 0; i < count; i++) out.push(pts[Math.floor(rand() * pts.length)] || [0, 0]);
  return out;
}

// Sample pixel points from multi-line canvas text (auto-scales each line to fit)
export function sampleMultiLineTextPoints(lines, count, rand) {
  const W = 960;
  const H = 420;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "#fff";
  g.strokeStyle = "#fff";
  g.lineWidth = 4;
  g.lineJoin = "round";
  g.textAlign = "center";
  g.textBaseline = "middle";

  for (const line of lines) {
    const txt = String(line.text || "").trim();
    if (!txt) continue;
    let size = line.maxFont || 86;
    const family = line.family || "'Noto Sans Bengali', Georgia, serif";
    g.font = `700 ${size}px ${family}`;
    const maxW = 860;
    let w = g.measureText(txt).width;
    if (w > maxW) {
      size = Math.max(30, Math.floor((size * maxW) / w));
      g.font = `700 ${size}px ${family}`;
    }
    g.strokeText(txt, W / 2, line.y);
    g.fillText(txt, W / 2, line.y);
  }

  const data = g.getImageData(0, 0, W, H).data;
  const pts = [];
  for (let y = 0; y < H; y += 2) {
    for (let x = 0; x < W; x += 2) {
      if (data[(y * W + x) * 4 + 3] > 120) {
        pts.push([(x - W / 2) / (W / 2), -(y - H / 2) / (W / 2)]);
      }
    }
  }
  const out = [];
  for (let i = 0; i < count; i++) {
    out.push(pts[Math.floor(rand() * pts.length)] || [0, 0]);
  }
  return out;
}
