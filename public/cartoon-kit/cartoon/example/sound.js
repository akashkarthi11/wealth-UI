const fs = require('fs');
// Sound effects made from scratch: a thud, a whoosh, a hit and a shield chime.
function sound(file, SECONDS) {
  const R = 48000, a = new Float32Array(R * SECONDS); let s = 1;
  const noise = () => ((s = (s * 16807) % 2147483647) / 1073741823) - 1;
  const add = (at, len, fn) => { for (let i = 0; i < len * R; i++) { const t = i / R, j = Math.floor(at * R) + i; if (j < a.length) a[j] += fn(t, t / len); } };
  let low = 0;
  add(.35, .7, (t, u) => Math.sin(2 * Math.PI * (900 - 700 * u) * t) * .12 * u);
  add(1.05, .9, t => (Math.sin(2 * Math.PI * 55 * t) * .8 + noise() * .3) * Math.exp(-t * 6));
  add(4.55, 1.0, (t, u) => { low += (noise() - low) * (.02 + u * .2); return low * 1.1 * Math.sin(Math.PI * u); });
  add(5.55, 1.3, t => (Math.sin(2 * Math.PI * 70 * t) + noise() * .9 * Math.exp(-t * 9)) * .8 * Math.exp(-t * 4));
  add(6.35, .5, t => noise() * .25 * Math.exp(-t * 12));
  [523, 659, 784, 1047].forEach((f, i) => add(8.45 + i * .09, 1.5, t => Math.sin(2 * Math.PI * f * t) * .16 * Math.exp(-t * 2.2) * Math.min(1, t * 60)));
  const b = Buffer.alloc(44 + a.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + a.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(R, 24); b.writeUInt32LE(R * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(a.length * 2, 40);
  a.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v * .72)) * 30000), 44 + i * 2));
  fs.writeFileSync(file, b);
}
module.exports = sound;
