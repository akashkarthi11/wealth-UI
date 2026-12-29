// Downloads the cartoon kit and its 3D library from the Wealth site into ./cartoon-kit
//   node get.mjs
// Also needed, from their makers: Node.js 22+, Google Chrome or Chromium, and FFmpeg (libx264, aac):
// on your PATH, in FFMPEG, or: cd cartoon-kit && npm install @ffmpeg-installer/ffmpeg --ignore-scripts
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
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
