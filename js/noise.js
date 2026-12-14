// Seeded gradient (Perlin) noise in 2D and 3D, with fractal sums.
// Values are roughly in −1..1; the quintic fade makes them smooth (C2).

export function rng(seed) {
  // mulberry32
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const lerp = (a, b, t) => a + (b - a) * t;

export function makeNoise(seed = 1) {
  const r = rng(seed * 7919 + 13);
  const perm = new Uint8Array(512);
  const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const G2 = [...Array(16)].map((_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
  const G3 = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
              [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1], [1, 1, 0], [-1, 1, 0], [0, -1, 1], [0, -1, -1]];

  function n2(x, y) {
    const X = Math.floor(x), Y = Math.floor(y), xf = x - X, yf = y - Y;
    const xi = X & 255, yi = Y & 255;
    const g = (i, j, dx, dy) => { const v = G2[perm[perm[xi + i] + yi + j] & 15]; return v[0] * dx + v[1] * dy; };
    const u = fade(xf), v = fade(yf);
    return 1.4 * lerp(lerp(g(0, 0, xf, yf), g(1, 0, xf - 1, yf), u), lerp(g(0, 1, xf, yf - 1), g(1, 1, xf - 1, yf - 1), u), v);
  }
  function n3(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    const xf = x - X, yf = y - Y, zf = z - Z, xi = X & 255, yi = Y & 255, zi = Z & 255;
    const g = (i, j, k, dx, dy, dz) => { const v = G3[perm[perm[perm[xi + i] + yi + j] + zi + k] & 15]; return v[0] * dx + v[1] * dy + v[2] * dz; };
    const u = fade(xf), v = fade(yf), w = fade(zf);
    return lerp(
      lerp(lerp(g(0, 0, 0, xf, yf, zf), g(1, 0, 0, xf - 1, yf, zf), u), lerp(g(0, 1, 0, xf, yf - 1, zf), g(1, 1, 0, xf - 1, yf - 1, zf), u), v),
      lerp(lerp(g(0, 0, 1, xf, yf, zf - 1), g(1, 0, 1, xf - 1, yf, zf - 1), u), lerp(g(0, 1, 1, xf, yf - 1, zf - 1), g(1, 1, 1, xf - 1, yf - 1, zf - 1), u), v), w);
  }
  // Fractal sum, normalised so the amplitude stays about 1
  function fbm(x, y, octaves = 4, gain = 0.5, lac = 2) {
    let s = 0, a = 1, f = 1, n = 0;
    for (let o = 0; o < octaves; o++) { s += a * n2(x * f + o * 17.3, y * f - o * 9.1); n += a; a *= gain; f *= lac; }
    return s / n;
  }
  // Ridged fractal: sharp crests where the noise crosses zero; 0..1
  function ridged(x, y, octaves = 5, gain = 0.5, lac = 2.1) {
    let s = 0, a = 1, f = 1, n = 0, w = 1;
    for (let o = 0; o < octaves; o++) {
      let v = 1 - Math.abs(n2(x * f + o * 31.7, y * f + o * 5.3));
      v *= v;
      s += a * v * w; n += a;
      w = Math.min(1, Math.max(0, v * 1.5));   // later octaves follow the crests
      a *= gain; f *= lac;
    }
    return s / n;
  }
  return { n2, n3, fbm, ridged, rand: rng(seed * 104729 + 7) };
}
