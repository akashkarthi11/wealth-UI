// Makes one AI shot with ComfyUI on this laptop: node cartoon/ai-shot.mjs <shot folder>
// Reads <folder>/shot.json and the reference images beside it, writes <folder>/raw.mp4 and <folder>/progress.txt.
// Settings: ~/.finance-videos/ai-shot.json  { "comfy": "http://127.0.0.1:8188", "workflow": "C:/ai-video-trial/shot-workflow.json" }
// The workflow is one saved from ComfyUI with Export (API). Nodes are found by their title (ai-video.md):
//   "WEALTH prompt"  "WEALTH negative"  "WEALTH image 1"  "WEALTH image 2"  "WEALTH size"  "WEALTH seed"
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const folder = path.resolve(process.argv[2] || '');
const fail = text => { console.error(text); process.exit(1); };
const home = process.env.FARM_HOME || path.join(os.homedir(), '.finance-videos');
let settings = {};
try { settings = JSON.parse(fs.readFileSync(path.join(home, 'ai-shot.json'), 'utf8')); } catch { fail('No settings: write ' + path.join(home, 'ai-shot.json') + ' as ai-video.md says.'); }
const comfy = String(settings.comfy || 'http://127.0.0.1:8188').replace(/\/+$/, '');
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(comfy)) fail('ComfyUI must run on this laptop (http://127.0.0.1:8188): the reference images go nowhere else.');
let shot, workflow;
try { shot = JSON.parse(fs.readFileSync(path.join(folder, 'shot.json'), 'utf8')); } catch { fail('No readable shot.json in ' + folder); }
try { workflow = JSON.parse(fs.readFileSync(String(settings.workflow), 'utf8')); } catch { fail('The workflow file could not be read: ' + settings.workflow); }
const progress = text => { try { fs.writeFileSync(path.join(folder, 'progress.txt'), text); } catch { /* only a note */ } };
const nodes = title => Object.values(workflow).filter(node => String(node?._meta?.title || '').trim().toLowerCase() === title);

// What is seen, then how each character looks, from the owner's own words.
const looks = (shot.characters || []).map((one, index) => {
  const details = one.details || {}, form = index === 0 && shot.form > 1 ? (details.forms || [])[shot.form - 2] : null;
  const words = Object.entries(details).filter(([name, value]) => typeof value === 'string' && value.trim() && name !== 'note').map(([name, value]) => name + ': ' + value.trim()).join('; ').slice(0, 400);
  return one.name + ' (' + words + (form?.look ? '; now as ' + form.name + ': ' + form.look : '') + ')';
});
const prompt = [shot.action, ...looks].join('. ').slice(0, 1800);

const call = async (route, options) => {
  const reply = await fetch(comfy + route, { signal: AbortSignal.timeout(120000), ...options });
  if (!reply.ok) throw new Error('ComfyUI answered ' + reply.status + ' for ' + route.split('?')[0] + ': ' + (await reply.text()).slice(0, 300));
  return reply;
};

try {
  const images = (shot.characters || []).map(one => (one.images || [])[0]).filter(Boolean);
  for (const [index, name] of images.slice(0, 2).entries()) {
    const form = new FormData();
    form.append('image', new Blob([fs.readFileSync(path.join(folder, name))]), 'wealth-' + path.basename(folder) + '-' + name);
    form.append('overwrite', 'true');
    const kept = await (await call('/upload/image', { method: 'POST', body: form })).json();
    for (const node of nodes('wealth image ' + (index + 1))) node.inputs.image = kept.subfolder ? kept.subfolder + '/' + kept.name : kept.name;
  }
  if (!nodes('wealth prompt').length) fail('The workflow has no node titled "WEALTH prompt".');
  for (const node of nodes('wealth prompt')) node.inputs.text = prompt;
  // The model makes 4k+1 pictures: as many as the shot shows at its rate, and never more than it was taught for.
  const frames = Math.min(121, Math.max(5, Math.round(shot.seconds * shot.fps / 4) * 4 + 1));
  for (const node of nodes('wealth size')) {
    if ('width' in node.inputs) node.inputs.width = shot.width;
    if ('height' in node.inputs) node.inputs.height = shot.height;
    if ('length' in node.inputs) node.inputs.length = frames;
  }
  const seed = Math.floor(Math.random() * 2 ** 31);
  for (const node of nodes('wealth seed')) for (const name of ['seed', 'noise_seed']) if (name in node.inputs) node.inputs[name] = seed;
  progress('asked ComfyUI for ' + frames + ' pictures');
  const queued = await (await call('/prompt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: workflow, client_id: 'wealth-shot' }) })).json();
  if (!queued.prompt_id) fail('ComfyUI did not take the workflow: ' + JSON.stringify(queued).slice(0, 300));
  const started = Date.now(), limit = (+settings.minutes || 90) * 60000;
  let done = null;
  while (!done) {
    if (Date.now() - started > limit) fail('The clip was not ready after ' + limit / 60000 + ' minutes.');
    await new Promise(next => setTimeout(next, 5000));
    const history = await (await call('/history/' + queued.prompt_id)).json();
    done = history[queued.prompt_id] || null;
    progress('making the clip, ' + Math.round((Date.now() - started) / 60000) + ' minutes so far');
  }
  if (done.status && done.status.status_str === 'error') fail('ComfyUI stopped with an error: ' + JSON.stringify(done.status.messages || '').slice(0, 300));
  const files = Object.values(done.outputs || {}).flatMap(out => [...(out.videos || []), ...(out.gifs || []), ...(out.images || [])]).filter(file => file?.filename);
  const movie = files.find(file => /\.(mp4|webm|mov|mkv)$/i.test(file.filename));
  const fetchOut = async (file, to) => fs.writeFileSync(to, Buffer.from(await (await call('/view?' + new URLSearchParams({ filename: file.filename, subfolder: file.subfolder || '', type: file.type || 'output' }))).arrayBuffer()));
  const raw = path.join(folder, 'raw.mp4');
  if (movie) {
    await fetchOut(movie, path.join(folder, 'raw-model' + path.extname(movie.filename)));
    fs.renameSync(path.join(folder, 'raw-model' + path.extname(movie.filename)), raw);
  } else {
    // A workflow that saves pictures: they become a film at the model's own speed.
    const stills = files.filter(file => /\.(png|jpg|jpeg|webp)$/i.test(file.filename));
    if (!stills.length) fail('The workflow gave no video and no pictures. Its last node must save one.');
    for (const [index, file] of stills.entries()) await fetchOut(file, path.join(folder, 'still-' + String(index).padStart(4, '0') + path.extname(file.filename)));
    const ffmpeg = process.env.FFMPEG || settings.ffmpeg || 'ffmpeg';
    const made = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-framerate', String(stills.length / shot.seconds), '-i', path.join(folder, 'still-%04d' + path.extname(stills[0].filename)), '-pix_fmt', 'yuv420p', raw]);
    if (made.status !== 0) fail('The pictures could not be made into a film.');
  }
  progress('clip made');
} catch (e) {
  fail(e.cause?.code === 'ECONNREFUSED' ? 'ComfyUI is not running on ' + comfy + '. Start it first.' : e.message);
}
