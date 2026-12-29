// Downloads the cartoon kit and its 3D library from the Wealth site into ./cartoon-kit
//   node get.mjs            the kit and three.js
//   node get.mjs --ffmpeg   also our copy of FFmpeg (Windows 64-bit, GPL-3.0), only when it cannot be had from its maker;
//                           never to get around a network or security block
// Also needed, from their makers: Node.js 22+, Google Chrome or Chromium, and FFmpeg (libx264, aac):
// on your PATH, in FFMPEG, or: cd cartoon-kit && npm install @ffmpeg-installer/ffmpeg --ignore-scripts
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
const BASE = 'https://wealthapp-pro.vercel.app/cartoon-kit/';
const get = async name => { const r = await fetch(BASE + name); if (!r.ok) throw new Error(name + ': ' + r.status); return Buffer.from(await r.arrayBuffer()); };
const { files } = JSON.parse(await get('manifest.json'));
for (const [from, to] of files) {
  if (to.includes('..') || path.isAbsolute(to)) throw new Error('bad file name: ' + to);
  const file = path.join('cartoon-kit', to);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, await get(from));
}
console.log(files.length + ' files are in cartoon-kit. Read cartoon-kit/cartoon/README.md.');
if (process.argv.includes('--ffmpeg')) {
  if (process.platform !== 'win32') throw new Error('Our copy of FFmpeg is for Windows 64-bit only. Install FFmpeg from its maker.');
  const info = JSON.parse(await get('ffmpeg/win64.json')), pieces = [];
  for (const p of info.parts) pieces.push(await get(p));
  const exe = gunzipSync(Buffer.concat(pieces));
  if (createHash('sha256').update(exe).digest('hex') !== info.sha256) throw new Error('FFmpeg did not arrive whole; nothing was written.');
  await mkdir('cartoon-kit/bin', { recursive: true });
  await writeFile('cartoon-kit/bin/ffmpeg.exe', exe);
  for (const f of ['NOTICE.txt', 'GPL-3.0.txt']) await writeFile('cartoon-kit/bin/' + f, await get('ffmpeg/' + f));
  console.log('FFmpeg is in cartoon-kit/bin (licence beside it).');
}
