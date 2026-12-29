const fs = require('fs');
// Engine, wind and road noise made from scratch.
function sound(file, SECONDS) {
  const R = 48000, a = new Float32Array(R * SECONDS); let s = 1, p = 0, low = 0, wind = 0;
  const noise = () => ((s = (s * 16807) % 2147483647) / 1073741823) - 1;
  const gears = [[0, 62, 105], [2.6, 78, 128], [5, 88, 150], [7.4, 96, 70], [SECONDS, 60, 60]];
  for (let i = 0; i < a.length; i++) {
    const t = i / R; let g = 0; while (t >= gears[g + 1][0]) g++;
    const [from, f0, f1] = gears[g], u = (t - from) / (gears[g + 1][0] - from), f = f0 + (f1 - f0) * Math.sqrt(u);
    p += 2 * Math.PI * f / R;
    low += (noise() - low) * .04; wind += (noise() - wind) * .25;
    const engine = Math.tanh(2.2 * (Math.sin(p) + .6 * Math.sin(2 * p + 1) + .35 * Math.sin(3 * p) + .2 * Math.sin(.5 * p))) * (.8 + .2 * Math.sin(p * .25));
    const fade = Math.min(1, t / .5, (SECONDS - t) / .6), shift = Math.min(1, .35 + (t - from) * 6);
    a[i] = (engine * .3 * shift + low * .5 + wind * .06) * fade;
  }
  const b = Buffer.alloc(44 + a.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + a.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(R, 24); b.writeUInt32LE(R * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(a.length * 2, 40);
  a.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 30000), 44 + i * 2));
  fs.writeFileSync(file, b);
}
module.exports = sound;
