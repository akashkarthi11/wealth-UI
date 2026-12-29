// A small cheerful tune and the story's sound effects, all made from scratch.
const fs = require('fs');
module.exports = function sound(file, SECONDS) {
  const R = 48000, a = new Float32Array(R * SECONDS); let s = 1;
  const noise = () => ((s = (s * 16807) % 2147483647) / 1073741823) - 1;
  const add = (at, len, fn) => { for (let i = 0; i < len * R; i++) { const t = i / R, j = Math.floor(at * R) + i; if (j < a.length) a[j] += fn(t, t / len); } };
  const sin = (f, t) => Math.sin(2 * Math.PI * f * t);
  const pluck = (at, f, v) => add(at, .7, t => (sin(f, t) + .3 * sin(f * 2, t) + .1 * sin(f * 3, t)) * v * Math.exp(-t * 6) * Math.min(1, t * 200));
  const happy = [523, 659, 784, 659, 587, 740, 880, 740], sad = [220, 262, 330, 262, 208, 247, 311, 247];
  for (let n = 0, t = .2; t < SECONDS - .6; n++, t += .3) {
    const dark = (t > 8 && t < 20) || (t > 34.6 && t < 36.2);
    pluck(t, (dark ? sad : happy)[n % 8], dark ? .09 : .07);
    if (n % 4 === 0) pluck(t, dark ? 110 : 131, .14);
  }
  const chime = at => [1047, 1319, 1568].forEach((f, i) => add(at + i * .06, .8, t => sin(f, t) * .1 * Math.exp(-t * 4)));
  const thud = at => add(at, .9, t => (sin(55, t) * .7 + noise() * .3) * Math.exp(-t * 6));
  for (let i = 0; i < 18; i++) add(1.6 + i * .13, .2, t => sin(1800 + (i * 137) % 700, t) * .06 * Math.exp(-t * 30));
  add(5.6, 2.2, (t, u) => (sin(70 + 30 * u, t) > 0 ? 1 : -1) * .05 * Math.min(1, t * 4));                 // engine
  [7.6, 8, 8.5, 34.9].forEach(at => add(at, .3, t => noise() * .45 * Math.exp(-t * 14)));                // coughs
  thud(14.8); thud(35.3);
  chime(20.5);
  for (let m = 0; m < 12; m++) { add(22.4 + m * .55, .25, t => sin(1500 + m * 70, t) * .14 * Math.exp(-t * 18)); }
  chime(29.2); chime(33);
  add(35.8, .45, (t, u) => noise() * .3 * Math.sin(Math.PI * u));
  add(36.2, 1.3, t => (sin(70, t) + noise() * .9 * Math.exp(-t * 9)) * .7 * Math.exp(-t * 4));
  chime(37.7); chime(38.3); chime(39.3);
  const b = Buffer.alloc(44 + a.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + a.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(R, 24); b.writeUInt32LE(R * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(a.length * 2, 40);
  a.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v * .9)) * 30000), 44 + i * 2));
  fs.writeFileSync(file, b);
};
