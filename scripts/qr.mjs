// A small QR encoder (byte mode, error correction M, versions 1-6), enough for a page URL.
const SPEC = [null, [26, 10, 1], [44, 16, 1], [70, 26, 1], [100, 18, 2], [134, 24, 2], [172, 16, 4]];

const EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 256) x ^= 0x11d;
}
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

// Reed-Solomon error correction bytes for one block.
const correction = (data, length) => {
  let generator = [1];
  for (let i = 0; i < length; i++) {
    const next = [...generator, 0];
    generator.forEach((c, j) => (next[j + 1] ^= mul(c, EXP[i])));
    generator = next;
  }
  const rest = [...data, ...Array(length).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const lead = rest[i];
    generator.forEach((c, j) => (rest[i + j] ^= mul(c, lead)));
  }
  return rest.slice(data.length);
};

const matrix = (text) => {
  const bytes = [...Buffer.from(text, "utf8")];
  const version = SPEC.findIndex((s) => s && s[0] - s[1] * s[2] >= bytes.length + 2);
  if (version < 1) throw new Error(`Too long for a QR code: ${text}`);
  const [total, ecLength, blocks] = SPEC[version];
  const capacity = total - ecLength * blocks;

  let bits = "0100" + bytes.length.toString(2).padStart(8, "0");
  bytes.forEach((b) => (bits += b.toString(2).padStart(8, "0")));
  bits += "0".repeat(Math.min(4, capacity * 8 - bits.length));
  bits += "0".repeat((8 - (bits.length % 8)) % 8);
  const data = bits.match(/.{8}/g).map((b) => parseInt(b, 2));
  for (let pad = 0; data.length < capacity; pad++) data.push(pad % 2 ? 0x11 : 0xec);

  const size = capacity / blocks;
  const parts = Array.from({ length: blocks }, (_, i) => data.slice(i * size, (i + 1) * size));
  const checks = parts.map((p) => correction(p, ecLength));
  const stream = [];
  for (let i = 0; i < size; i++) parts.forEach((p) => stream.push(p[i]));
  for (let i = 0; i < ecLength; i++) checks.forEach((c) => stream.push(c[i]));

  const n = version * 4 + 17;
  const grid = Array.from({ length: n }, () => Array(n).fill(null));
  const set = (r, c, v) => {
    if (r >= 0 && r < n && c >= 0 && c < n) grid[r][c] = v;
  };
  const finder = (top, left) => {
    for (let r = -1; r <= 7; r++)
      for (let c = -1; c <= 7; c++) {
        const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        set(top + r, left + c, ring !== 2 && ring <= 3);
      }
  };
  finder(0, 0);
  finder(0, n - 7);
  finder(n - 7, 0);
  if (version > 1)
    for (let r = -2; r <= 2; r++)
      for (let c = -2; c <= 2; c++) set(n - 7 + r, n - 7 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  for (let i = 8; i < n - 8; i++) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  // Format information: level M (00) with mask 0 (000) is all zeros before the fixed XOR mask.
  const format = 0x5412;
  for (let i = 0; i < 15; i++) {
    const bit = Boolean((format >> i) & 1);
    set(i < 6 ? i : i < 8 ? i + 1 : n - 15 + i, 8, bit);
    set(8, i < 8 ? n - 1 - i : i < 9 ? 15 - i : 14 - i, bit);
  }
  grid[n - 8][8] = true;

  let k = 0;
  let upward = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < n; step++) {
      const r = upward ? n - 1 - step : step;
      for (const c of [col, col - 1]) {
        if (grid[r][c] !== null) continue;
        const dark = k < stream.length * 8 && (stream[k >> 3] >> (7 - (k % 8))) & 1;
        grid[r][c] = Boolean(dark) !== ((r + c) % 2 === 0);
        k++;
      }
    }
    upward = !upward;
  }
  return grid;
};

export const qrSvg = (text, label) => {
  const grid = matrix(text);
  const size = grid.length + 8;
  const path = grid.flatMap((row, r) => row.map((dark, c) => (dark ? `M${c + 4} ${r + 4}h1v1h-1z` : ""))).join("");
  return `<svg class="mk-qr" viewBox="0 0 ${size} ${size}" role="img" aria-label="${label}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#15151f"/></svg>`;
};
