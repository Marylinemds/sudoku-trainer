// Draws the home-screen icons (an X-Wing on a teal ground) without any image library.
const zlib = require('zlib'), fs = require('fs'), path = require('path');
const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xEDB88320 : 0); } return ~c >>> 0; };
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), l = Buffer.alloc(4), e = Buffer.alloc(4); l.writeUInt32BE(d.length); e.writeUInt32BE(crc(b)); return Buffer.concat([l, b, e]); };
function color(u, v) {                               // u, v in 0..1; the board covers the middle 70%
  const x = (u - .15) / .7 * 3, y = (v - .15) / .7 * 3;
  if (x < 0 || y < 0 || x >= 3 || y >= 3) return [15, 92, 110];
  const fx = x % 1, fy = y % 1, gap = .045;
  if (fx < gap || fy < gap || fx > 1 - gap || fy > 1 - gap) return [15, 92, 110];
  const cx = x | 0, cy = y | 0;
  if (cx !== 1 && cy !== 1) return [255, 223, 90];
  if (cx === 1 && cy === 1 && Math.hypot(fx - .5, fy - .5) < .27) return [232, 69, 44];
  return [255, 255, 255];
}
for (const n of [192, 512]) {
  const raw = Buffer.alloc(n * (n * 3 + 1)), s = 3;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const sum = [0, 0, 0];
    for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) color((x + (i + .5) / s) / n, (y + (j + .5) / s) / n).forEach((c, k) => sum[k] += c);
    sum.forEach((c, k) => raw[y * (n * 3 + 1) + 1 + x * 3 + k] = Math.round(c / s / s));
  }
  const h = Buffer.alloc(13); h.writeUInt32BE(n, 0); h.writeUInt32BE(n, 4); h[8] = 8; h[9] = 2;
  fs.writeFileSync(path.join(__dirname, `../icon-${n}.png`), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', h), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
