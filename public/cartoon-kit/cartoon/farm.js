// Renders one video across several laptops, through the Wealth app (More > Video ideas > Render laptops).
//   node --use-system-ca cartoon/farm.js setup <site>      once per laptop; the key comes in RENDER_KEY
//   node --use-system-ca cartoon/farm.js health            tells the app this laptop is ready
//   node --use-system-ca cartoon/farm.js work [--once]     a helper: waits for parts and renders them
//   node --use-system-ca cartoon/farm.js work --until-idle 10               stops by itself after 10 minutes with no part (online graphics)
//   node --use-system-ca cartoon/farm.js render <folder> [--parts 4] [--4k] [--blur 4] [--fps 24] [--idea <id>]
//                                                          the main laptop: starts a video, helps, collects, joins
//                                                          --idea ties it to the planned video: its ticked laptops, start time, joining and pictures a second are followed
//                                                          --fps (2, 12, 24, 30 or 60) sets the pictures a second itself; without it and without --idea it is 60
//   node --use-system-ca cartoon/farm.js design next [--wait]        a designer laptop: takes the next character, writes design/<folder>
//   node --use-system-ca cartoon/farm.js design progress <folder> <percent> <minutes left> "step"
//   node --use-system-ca cartoon/farm.js design send <folder>        sends the pictures, model.glb and note.txt back
//   node --use-system-ca cartoon/farm.js video progress <percent> <minutes left> "step"   shown on the Render laptops screen
//   node --use-system-ca cartoon/farm.js design models <folder>     the ready 3D models the owner added, into the design folder
//   node --use-system-ca cartoon/farm.js design motions              the movement files the owner added, into studio/02_animation/mixamo
//   node --use-system-ca cartoon/farm.js design list                 the approved characters and the channels that use each
//   node --use-system-ca cartoon/farm.js design get <name>           fetches an approved character: its pictures and model
//   node --use-system-ca cartoon/farm.js trial next [--wait]         a designer laptop: takes the next AI video trial, writes trial/<folder> (ai-trial.md)
//   node --use-system-ca cartoon/farm.js trial progress <folder> <percent> <minutes left> "step"
//   node --use-system-ca cartoon/farm.js trial send <folder>         sends clip-1.mp4 to clip-3.mp4, result.json and note.txt back
//   node --use-system-ca cartoon/farm.js shots work [--once]         an AI video: takes the shots one by one, makes each clip (ai-video.md) and sends it
// Only scene.html is sent; what it imports must already be in the kit on every laptop. A helper never runs sound.js.
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const { spawn, spawnSync, execFileSync } = require('child_process');

const root = path.join(__dirname, '..'), renderer = path.join(__dirname, 'render.js');
const home = process.env.FARM_HOME || path.join(os.homedir(), '.finance-videos'), keyFile = path.join(home, 'render-key.json');
const CHUNK = 2 * 1024 * 1024;
const FOLDER = /^[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*$/;
const [command, target] = process.argv.slice(2);
const flag = (name, other) => { const i = process.argv.indexOf('--' + name); return i < 0 ? other : +process.argv[i + 1]; };
const word = name => { const i = process.argv.indexOf('--' + name); return i < 0 ? '' : String(process.argv[i + 1] || ''); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const say = text => console.log(new Date().toLocaleTimeString('en-IN', { hour12: false }) + '  ' + text);
const sha256 = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const partFile = (folder, part) => path.join(folder, 'out', `part-${part - 1}-video.mp4`);
const IDLE = +process.env.FARM_IDLE_MS || 20000;
// Pictures a second this program films; anything else from the server is filmed at 60.
const RATES = [2, 12, 24, 30, 60], rateOf = fps => RATES.includes(fps) ? fps : 60;

function saved() {
  try { return JSON.parse(fs.readFileSync(keyFile, 'utf8')); } catch { throw new Error('This laptop is not set up. Run: farm.js setup <site>, with the key in RENDER_KEY.'); }
}

// One call at a time: a web filter on a work laptop may break calls sent side by side.
let queue = Promise.resolve();
function call(name, data = {}) {
  const next = queue.then(() => post(name, data));
  queue = next.catch(() => {});
  return next;
}
async function post(name, data) {
  const { site, key } = saved();
  for (let tries = 1; ; tries++) {
    let problem;
    try {
      const reply = await fetch(`${site}/api/render/v1/${name}`, { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(data), signal: AbortSignal.timeout(90000) });
      const body = await reply.json().catch(() => null);
      if (body && reply.status < 500) {
        if (body.code === 'key_invalid') throw Object.assign(new Error('The key is not valid: it was cut, or the laptop was removed. Stopping.'), { stop: true });
        if (body.code !== 'too_many') return body;
        problem = body.note;
      } else problem = 'the server answered ' + reply.status;
    } catch (e) {
      if (e.stop) throw e;
      problem = e.cause?.code || e.message;
    }
    if (tries >= 5) throw new Error(`${name}: ${problem}`);
    await wait(tries * (+process.env.FARM_RETRY_MS || 5000));
  }
}
const must = async (name, data) => { const r = await call(name, data); if (!r.ok) throw new Error(`${name}: ${r.note || r.code}`); return r.data || {}; };

const lines = (cmd, args) => { try { return execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000 }).split('\n').map(l => l.trim()).filter(Boolean); } catch { return []; } };
const firstLine = (cmd, args) => lines(cmd, args)[0] || '';
// Every graphics card (an NVIDIA one with its memory and driver), the processor and the RAM. Read once.
let hardware;
function machine() {
  if (hardware) return hardware;
  const nvidia = lines('nvidia-smi', ['--query-gpu=name,memory.total,driver_version', '--format=csv,noheader,nounits']).map(l => l.split(',').map(p => p.trim()))
    .filter(p => p.length === 3 && Number(p[1]) > 0).map(p => `${p[0]} ${Math.round(Number(p[1]) / 1024)} GB (driver ${p[2]})`);
  const named = process.platform === 'win32' ? lines('powershell', ['-NoProfile', '-Command', '(Get-CimInstance Win32_VideoController).Name']) : [];
  const cards = [...nvidia, ...named.filter(n => !nvidia.length || !/nvidia/i.test(n))];
  const missing = nvidia.length ? '' : named.some(n => /nvidia/i.test(n)) ? ' (nvidia-smi did not answer)' : ' (no NVIDIA card found)';
  const cpu = String(os.cpus()[0]?.model || '').replace(/\((R|TM)\)/gi, '').replace(/\bCPU\b|@.*$/g, '').replace(/\s+/g, ' ').trim();
  hardware = { gpu: cards.length ? cards.join(' + ') + missing : '', about: [cpu && `${cpu}, ${os.cpus().length} threads`, `${Math.round(os.totalmem() / 2 ** 30)} GB RAM`].filter(Boolean).join(' · ') };
  return hardware;
}
function health() {
  const own = path.join(root, 'bin', 'ffmpeg.exe');
  const ffmpeg = process.env.FFMPEG || (fs.existsSync(own) ? own : null) || (() => { try { return require('../node_modules/@ffmpeg-installer/ffmpeg').path; } catch { return 'ffmpeg'; } })();
  let chrome = '';
  for (const folder of ['C:\\Program Files\\Google\\Chrome\\Application', 'C:\\Program Files (x86)\\Google\\Chrome\\Application']) {
    try { chrome = chrome || fs.readdirSync(folder).find(n => /^\d+\./.test(n)) || ''; } catch {}
  }
  if (!chrome && process.platform !== 'win32') chrome = firstLine('google-chrome', ['--version']);
  const { gpu, about } = machine();
  let freeGb = '';
  try { const disk = fs.statfsSync(root); freeGb = String(Math.floor(disk.bavail * disk.bsize / 1e9)); } catch {}
  return { node: process.versions.node, chrome, ffmpeg: (/version (\S+)/.exec(firstLine(ffmpeg, ['-version'])) || [])[1] || 'missing', gpu, freeGb, os: `${os.type()} ${os.release()} · ${about}` };
}

function run(args, env, watch) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [renderer, ...args], { stdio: 'inherit', env: { ...process.env, ...env } });
    if (watch) watch(child);
    child.on('close', code => code ? reject(new Error('the render stopped with ' + code)) : resolve());
  });
}

// Renders one claimed part and sends it. A sent scene goes to <top>/_farm-<name>, so its imports still resolve.
async function renderPart(job) {
  if (!FOLDER.test(job.title) || !(job.part >= 1 && job.part <= job.parts)) throw new Error('the job from the server is not one this program renders');
  const [top, name] = job.title.split('/'), folder = path.join(root, top, '_farm-' + name);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'scene.html'), job.scene);
  say(`part ${job.part} of ${job.parts}: rendering ${job.title} at ${job.width} wide, ${rateOf(job.fps)} pictures a second`);
  const file = partFile(folder, job.part);
  fs.rmSync(file, { force: true });
  let lost = false, cut = null, child, timer;
  const beat = async () => {
    try {
      const reply = await call('beat', { jobId: job.jobId, part: job.part });
      if (!reply.ok) { lost = true; child.kill(); }
    } catch (e) {
      if (e.stop) { cut = e; lost = true; child.kill(); } else say('the server is not answering: ' + e.message);
    }
  };
  try {
    await run([folder, '--part', `${job.part}/${job.parts}`, '--blur', String(Math.trunc(job.blur)), '--fps', String(rateOf(job.fps)), '--no-sound'], { RENDER_W: String(Math.trunc(job.width)), RENDER_LOCKED: '1', RENDER_PARTS: '', RENDER_SECONDS: '', RENDER_OUT: '' },
      started => { child = started; timer = setInterval(beat, +process.env.FARM_BEAT_MS || 60000); });
  } catch (e) {
    if (!lost) throw e;
  } finally { clearInterval(timer); }
  if (cut) throw cut;
  if (lost) { say('this part is no longer ours; stopped'); return null; }
  if (!fs.existsSync(file) || !fs.statSync(file).size) throw new Error('the part was not filmed; see the messages above');
  const size = fs.statSync(file).size, handle = fs.openSync(file, 'r'), piece = Buffer.alloc(CHUNK);
  try {
    for (let offset = 0; offset < size; ) {
      const read = fs.readSync(handle, piece, 0, CHUNK, offset);
      await must('chunk', { jobId: job.jobId, part: job.part, offset, bytes: piece.subarray(0, read).toString('base64') });
      offset += read;
      say(`part ${job.part}: sent ${Math.round(offset / 1048576)} of ${Math.round(size / 1048576)} MB`);
    }
  } finally { fs.closeSync(handle); }
  await must('part-done', { jobId: job.jobId, part: job.part, sha256: sha256(file) });
  say(`part ${job.part}: done`);
  return file;
}

async function work(once) {
  const idleMax = flag('until-idle', 0) * 60000;
  say(idleMax ? `waiting for work; stops after ${idleMax / 60000} minutes with none` : 'waiting for work; stop with Ctrl+C');
  for (let last = 0, quiet = Date.now(); ; ) {
    if (Date.now() - last > 60000) { await must('health', health()); last = Date.now(); }
    const job = await must('claim', { rates: true });
    if (job.part) {
      await renderPart(job);
      if (once) return;
      last = 0; quiet = Date.now();
    } else if (idleMax && Date.now() - quiet > idleMax) return say('no work for a while; stopping');
    else await wait(IDLE);
  }
}

// Sends one file to the server in pieces.
async function sendFile(chunkCall, doneCall, about, file) {
  const size = fs.statSync(file).size, handle = fs.openSync(file, 'r'), piece = Buffer.alloc(CHUNK);
  try {
    for (let offset = 0; offset < size; ) {
      const read = fs.readSync(handle, piece, 0, CHUNK, offset);
      await must(chunkCall, { ...about, offset, bytes: piece.subarray(0, read).toString('base64') });
      offset += read;
    }
  } finally { fs.closeSync(handle); }
  await must(doneCall, { ...about, sha256: sha256(file) });
}

// Fetches one file from the server in pieces; the size it had.
async function fetchInto(fetchCall, about, file) {
  const handle = fs.openSync(file, 'w');
  let size = 1, offset = 0;
  try {
    for (; offset < size; ) {
      const got = await must(fetchCall, { ...about, offset });
      const bytes = Buffer.from(got.bytes, 'base64');
      if (!bytes.length) throw new Error(path.basename(file) + ' stopped arriving');
      fs.writeSync(handle, bytes, 0, bytes.length, offset);
      offset += bytes.length; size = got.size;
    }
  } finally { fs.closeSync(handle); }
  return size;
}

async function render() {
  const folder = path.resolve(target || ''), name = path.relative(root, folder).split(path.sep).join('/');
  const scene = path.join(folder, 'scene.html');
  if (!target || !FOLDER.test(name) || !fs.existsSync(scene)) throw new Error('usage: farm.js render <folder like realistic/drive> [--idea <id of the planned video>]');
  const parts = flag('parts', 4), width = process.argv.includes('--4k') ? 3840 : 1920, blur = flag('blur', 4), fps = flag('fps', 0), started = Date.now(), ideaId = word('idea');
  if (fps && !RATES.includes(fps)) throw new Error('--fps can be ' + RATES.join(', '));
  if (ideaId && !/^[0-9a-f-]{36}$/i.test(ideaId)) throw new Error('--idea takes the id of the planned video, as the ideas call gives it');
  await must('health', health());
  const { jobId, joinIn, fps: rate } = await must('job-start', { title: name, scene: fs.readFileSync(scene, 'utf8'), parts, width, blur, ...(fps ? { fps } : {}), ...(ideaId ? { ideaId } : {}) });
  // An app that does not know the rate yet would film at 60 without saying so.
  if (fps && rate !== fps) { await must('job-done').catch(() => {}); throw new Error('the app did not take --fps; it films at 60 only until it is updated'); }
  const out = path.join(folder, 'out'), mine = new Map();
  fs.mkdirSync(out, { recursive: true });
  // Both steps are safe to repeat: the parts are deleted only after a good join.
  const again = (args, env) => run(args, env).catch(e => { say(`${args[1]} failed (${e.message}); trying once more`); return run(args, env); });
  let inApp = joinIn === 'app', soundMade = false;
  say(`video started: ${parts} parts, ${rateOf(rate)} pictures a second. ${ideaId ? 'The laptops ticked for it take parts from its start time.' : 'Helpers running "farm.js work" take parts by themselves.'}`);
  if (inApp) {
    // The app joins the parts, so it needs the sound before the last part arrives.
    await again([folder, '--sound'], { RENDER_W: '' });
    soundMade = true;
    const own = path.join(folder, 'audio.wav'), sound = fs.existsSync(own) ? own : path.join(out, 'sfx.wav');
    await sendFile('sound-chunk', 'sound-done', { jobId }, sound);
    say('the sound is with the app; it joins the parts when the last one arrives');
  }
  let job;
  for (;;) {
    const next = await must('claim', { rates: true });
    if (next.part) {
      const made = await renderPart(next);
      if (made) { fs.copyFileSync(made, partFile(folder, next.part)); mine.set(next.part, sha256(made)); }
      continue;
    }
    job = (await must('job', { jobId })).job;
    const status = job && job.id === jobId ? job.status || 'open' : 'cancelled';
    if (status === 'joined') break;
    if (status !== 'open') throw new Error('the video was replaced by a newer one');
    const open = job.list.filter(one => one.state !== 'sent');
    if (!open.length) {
      if (!inApp) break;
      if (job.joinNote) { say(job.joinNote); inApp = false; break; }
      say('all parts are with the app; waiting for it to join them');
    } else say('waiting for ' + open.map(one => `part ${one.part} (${one.laptop || 'no laptop yet'})`).join(', '));
    await must('health', health());
    await wait(IDLE);
  }
  const video = path.join(out, 'video.mp4');
  if (job.status === 'joined') {
    const size = await fetchInto('fetch-video', { jobId }, video);
    if (fs.statSync(video).size !== size) throw new Error('the joined video did not arrive whole; run the command again');
    return say(`video ready in ${Math.round((Date.now() - started) / 1000)} s, joined in the app: ${video}`);
  }
  for (const one of job.list) {
    const file = partFile(folder, one.part);
    if (mine.get(one.part) === one.sha256) continue;
    await fetchInto('fetch', { jobId, part: one.part }, file);
    if (sha256(file) !== one.sha256) throw new Error(`part ${one.part} did not arrive whole; run the command again`);
    say(`part ${one.part}: received from ${one.laptop}`);
  }
  if (!soundMade) await again([folder, '--sound'], { RENDER_W: '' });
  await again([folder, '--join', String(parts)], { RENDER_OUT: '' });
  await must('job-done');
  say(`video ready in ${Math.round((Date.now() - started) / 1000)} s: ${video}`);
}

async function setup() {
  const site = String(target || '').replace(/\/+$/, ''), key = (process.env.RENDER_KEY || '').trim();
  if (!/^https:\/\//.test(site) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(site)) throw new Error('usage: farm.js setup https://<your site>');
  if (!/^rk_[A-Za-z0-9_-]{43}$/.test(key)) throw new Error('Put the render key in the RENDER_KEY variable.');
  fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(keyFile, JSON.stringify({ site, key }), { mode: 0o600 });
  say((await call('health', health())).note || 'saved');
}

// Characters: files here are data only (pictures, a model, text); nothing that arrives is ever run.
const EXTENSION = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'model/gltf-binary': 'glb' };
const RESULTS = ['front', 'side', 'face', 'expressions', 'model', 'clip'];
// The normal form's files have no prefix; each added form's files start with f2- or f3-, in the order of details.forms.
const prefixes = details => ['', ...(details?.forms || []).map((form, index) => 'f' + (index + 2) + '-')];
const slug = (name, id) => (String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'character') + '-' + String(id).replace(/[^0-9a-f]/gi, '').slice(0, 6);
async function fetchFile(id, version, kind, size, file) {
  const handle = fs.openSync(file, 'w');
  try {
    for (let offset = 0; offset < size; ) {
      const got = await must('character-fetch', { id, version, kind, offset });
      const bytes = Buffer.from(got.bytes, 'base64');
      if (!bytes.length) throw new Error(kind + ' stopped arriving');
      fs.writeSync(handle, bytes, 0, bytes.length, offset);
      offset += bytes.length;
    }
  } finally { fs.closeSync(handle); }
}

// A picture's size is not in the list, so it is asked for until the size it reports has arrived. A missing one is skipped.
async function fetchPicture(id, version, kind, folder) {
  const pieces = [];
  for (let offset = 0, size = 1; offset < size; ) {
    const got = await call('character-fetch', { id, version, kind, offset });
    if (!got.ok) return;
    const bytes = Buffer.from(got.data.bytes, 'base64');
    if (!bytes.length) throw new Error(kind + ' stopped arriving');
    pieces.push(bytes);
    offset += bytes.length;
    size = got.data.size;
  }
  const all = Buffer.concat(pieces);
  const extension = all[0] === 0xff ? 'jpg' : all[0] === 0x89 ? 'png' : 'webp';
  fs.writeFileSync(path.join(folder, kind + '.' + extension), all);
}

async function designNext() {
  let job;
  for (let last = 0; ; ) {
    if (Date.now() - last > 60000) { await must('health', health()); last = Date.now(); }
    const reply = await call('design-next');
    if (!reply.ok) throw new Error(reply.note || reply.code);
    job = reply.data;
    if (job?.id) break;
    if (!process.argv.includes('--wait')) return say(reply.note || 'no character is waiting');
    await wait(IDLE);
  }
  const folder = path.join(root, 'design', slug(job.name, job.id) + '-v' + Math.trunc(job.version));
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'brief.json'), JSON.stringify({ id: job.id, version: job.version, name: job.name, details: job.details, changes: job.changes }, null, 2));
  for (const one of job.files || []) {
    if (!EXTENSION[one.mime] || !/^(ref[1-3]|(f[23]-)?(front|side|face|expressions|model))$/.test(one.kind)) continue;
    await fetchFile(job.id, one.version, one.kind, one.size, path.join(folder, (one.version ? 'previous-' : '') + one.kind + '.' + EXTENSION[one.mime]));
  }
  await ownerModels(job, folder);
  say('character to design: ' + folder);
  console.log(fs.readFileSync(path.join(folder, 'brief.json'), 'utf8'));
}

function brief(folder) {
  try { return JSON.parse(fs.readFileSync(path.join(folder, 'brief.json'), 'utf8')); } catch { throw new Error('no brief.json in ' + folder + '; run: farm.js design next (or trial next)'); }
}

async function designSend(folder) {
  const { id, version, details } = brief(folder);
  const kinds = prefixes(details).flatMap(prefix => RESULTS.map(base => prefix + base));
  const found = kinds.map(kind => [kind, (kind.endsWith('model') ? ['glb'] : kind.endsWith('clip') ? ['mp4'] : ['png', 'jpg', 'webp']).map(ext => path.join(folder, kind + '.' + ext)).find(f => fs.existsSync(f))]).filter(one => one[1]);
  const needed = ['front', 'model', ...prefixes(details).slice(1).map(prefix => prefix + 'front')];
  const missing = needed.filter(kind => !found.some(one => one[0] === kind));
  if (missing.length) throw new Error('still needed in ' + folder + ': ' + missing.join(', '));
  for (const [kind, file] of found) {
    const bytes = fs.readFileSync(file), max = (kind.endsWith('model') ? 16 : kind.endsWith('clip') ? 32 : 2) * 1024 * 1024;
    if (bytes.length > max) throw new Error(path.basename(file) + ' is larger than ' + max / 1048576 + ' MB; make it smaller');
    for (let offset = 0; offset < bytes.length; offset += CHUNK) await must('design-chunk', { id, version, kind, offset, bytes: bytes.subarray(offset, offset + CHUNK).toString('base64') });
    say('sent ' + path.basename(file));
  }
  const note = path.join(folder, 'note.txt');
  await must('design-done', { id, version, note: fs.existsSync(note) ? fs.readFileSync(note, 'utf8').trim().slice(0, 1000) : '' });
  say('sent back; the owner can check it now');
}

async function designList() {
  const { characters } = await must('character-list');
  console.log(JSON.stringify(characters || [], null, 2));
}

async function designGet(name) {
  const { characters } = await must('character-list');
  const one = (characters || []).find(c => c.name.toLowerCase() === String(name || '').toLowerCase());
  if (!one || !one.size) throw new Error('no approved character with that name. Approved: ' + ((characters || []).map(c => c.name).join(', ') || 'none'));
  const folder = path.join(root, 'characters', slug(one.name, one.id));
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'character.json'), JSON.stringify(one, null, 2));
  await fetchFile(one.id, one.version, 'model', one.size, path.join(folder, 'model.glb'));
  for (const prefix of prefixes(one.details)) {
    for (const base of ['front', 'side', 'face', 'expressions']) await fetchPicture(one.id, one.version, prefix + base, folder);
    const extra = prefix && (one.files || []).find(f => f.kind === prefix + 'model');
    if (extra) await fetchFile(one.id, one.version, extra.kind, extra.size, path.join(folder, extra.kind + '.glb'));
  }
  say(one.name + ', version ' + one.version + ': ' + folder);
}

// "35% · about 40 min left at 14:05 · modelling the face", from the percent, minutes left and step given from this argument on.
function progressLine(from) {
  const percent = Math.round(Number(process.argv[from])), left = Math.round(Number(process.argv[from + 1]));
  if (!(percent >= 0 && percent <= 100) || !(left >= 0)) throw new Error('give the percent done (0 to 100) and the minutes left, then the step');
  const at = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' });
  const time = left < 90 ? left + ' min' : Math.round(left / 6) / 10 + ' hours';
  return (percent + '% · about ' + time + ' left at ' + at + ' · ' + String(process.argv[from + 2] || '')).slice(0, 200);
}

// The owner's ready models: owner-model.glb or .fbx, f2-owner-model and so on. Data only: opened by Blender, never run.
async function ownerModels(job, folder) {
  for (const one of job.models || []) {
    const form = Math.trunc(one.form);
    const name = (form > 1 ? 'f' + form + '-' : '') + 'owner-model.' + (/\.fbx$/i.test(one.name) ? 'fbx' : 'glb');
    const handle = fs.openSync(path.join(folder, name), 'w');
    try {
      for (let offset = 0; offset < one.size; ) {
        const got = await must('design-model', { id: job.id, version: job.version, form, offset });
        const bytes = Buffer.from(got.bytes, 'base64');
        if (!bytes.length) throw new Error(name + ' stopped arriving');
        fs.writeSync(handle, bytes, 0, bytes.length, offset);
        offset += bytes.length;
      }
    } finally { fs.closeSync(handle); }
    say('the owner\'s model: ' + name);
  }
}

// The owner's movement files, into the studio. Data only: they are opened by Blender, never run.
async function designMotions() {
  const { motions } = await must('design-motions');
  const folder = path.join(root, 'studio', '02_animation', 'mixamo');
  fs.mkdirSync(folder, { recursive: true });
  for (const one of motions || []) {
    const file = path.join(folder, String(one.name).replace(/[^A-Za-z0-9 _()+.,'-]/g, '_').replace(/^\.+/, '_') + '.fbx');
    const pieces = [];
    for (let offset = 0; offset < one.size; ) {
      const got = await must('design-motion', { id: one.id, offset });
      const bytes = Buffer.from(got.bytes, 'base64');
      if (!bytes.length) throw new Error(one.name + ' stopped arriving');
      pieces.push(bytes);
      offset += bytes.length;
    }
    fs.writeFileSync(file, Buffer.concat(pieces));
  }
  say((motions || []).length + ' movement files in ' + folder);
}

// An AI video trial: three short clips of a character from the owner's reference images, for the owner to judge.
const TRIAL_CLIP_MAX = 16 * 1024 * 1024;
async function trialNext() {
  let job;
  for (let last = 0; ; ) {
    if (Date.now() - last > 60000) { await must('health', health()); last = Date.now(); }
    const reply = await call('design-trial-next');
    if (!reply.ok) throw new Error(reply.note || reply.code);
    job = reply.data;
    if (job?.id) break;
    if (!process.argv.includes('--wait')) return say(reply.note || 'no AI trial is waiting');
    await wait(IDLE);
  }
  const folder = path.join(root, 'trial', slug(job.name, job.id));
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'brief.json'), JSON.stringify({ id: job.id, name: job.name, details: job.details }, null, 2));
  for (const one of job.files || []) {
    if (!EXTENSION[one.mime] || !/^ref[1-3]$/.test(one.kind)) continue;
    await fetchFile(job.id, 0, one.kind, one.size, path.join(folder, one.kind + '.' + EXTENSION[one.mime]));
  }
  say('AI trial to make: ' + folder);
  console.log(fs.readFileSync(path.join(folder, 'brief.json'), 'utf8'));
}

async function trialSend(folder) {
  const { id } = brief(folder);
  const clips = [1, 2, 3].map(n => [n, path.join(folder, 'clip-' + n + '.mp4')]).filter(one => fs.existsSync(one[1]));
  const note = path.join(folder, 'note.txt'), words = fs.existsSync(note) ? fs.readFileSync(note, 'utf8').trim().slice(0, 1000) : '';
  if (!clips.length && !words) throw new Error('nothing to send from ' + folder + ': no clip-1.mp4 to clip-3.mp4, and no note.txt that says why');
  // Every clip is checked before the first one is sent.
  for (const [, file] of clips) if (fs.statSync(file).size > TRIAL_CLIP_MAX) throw new Error(path.basename(file) + ' is larger than 16 MB; save it smaller (same pictures, more compression)');
  for (const [n, file] of clips) {
    const bytes = fs.readFileSync(file);
    for (let offset = 0; offset < bytes.length; offset += CHUNK) await must('design-trial-chunk', { id, n, offset, bytes: bytes.subarray(offset, offset + CHUNK).toString('base64') });
    say('sent ' + path.basename(file));
  }
  let result = {};
  try { result = JSON.parse(fs.readFileSync(path.join(folder, 'result.json'), 'utf8')); } catch { say('no readable result.json: the clips go without the measured numbers'); }
  await must('design-trial-done', { id, note: words, result });
  say(clips.length ? 'sent back; the owner can watch the clips now' : 'sent back as failed, with the note');
}

async function trial() {
  const rest = process.argv[4];
  if (target === 'next') return trialNext();
  const folder = path.resolve(rest || '');
  if (rest && target === 'send') return trialSend(folder);
  if (rest && target === 'progress') return void await must('design-trial-progress', { id: brief(folder).id, text: progressLine(5) });
  throw new Error('usage: farm.js trial next [--wait] | progress <folder> <percent> <minutes left> "step" | send <folder>');
}

// The program that makes one shot's clip: the kit's own ComfyUI driver, or the command in ~/.finance-videos/ai-shot.json.
function shotMaker() {
  try {
    const own = JSON.parse(fs.readFileSync(path.join(home, 'ai-shot.json'), 'utf8')).command;
    if (Array.isArray(own) && own.length && own.every(one => typeof one === 'string')) return own;
  } catch { /* no file: the kit's own driver */ }
  return [process.execPath, path.join(__dirname, 'ai-shot.mjs')];
}
function ffmpegPath() {
  const own = path.join(root, 'bin', 'ffmpeg.exe');
  return process.env.FFMPEG || (fs.existsSync(own) ? own : null) || (() => { try { return require('../node_modules/@ffmpeg-installer/ffmpeg').path; } catch { return 'ffmpeg'; } })();
}
const SHOT_RATES = [2, 12, 24, 30, 60];

// The pictures a second of a video file, or 0 when ffmpeg does not say.
function rawRate(file) {
  const told = spawnSync(ffmpegPath(), ['-hide_banner', '-i', file], { encoding: 'utf8' }).stderr || '';
  return +(/, ([\d.]+) fps/.exec(told) || [])[1] || 0;
}

// Makes one shot: the brief and the reference images go into shots/<job>/shot-<n>, the maker writes raw.mp4 there, and the clip is sent in the size, rate and length the app asked for.
async function makeShot(job) {
  const whole = x => Number.isInteger(x) && x > 0;
  if (!/^[0-9a-f-]{36}$/i.test(job.jobId) || !whole(job.part) || !whole(job.seconds) || job.seconds > 10 || !SHOT_RATES.includes(job.fps) || !whole(job.width) || !whole(job.height) || job.width > 1920 || job.height > 1920)
    throw new Error('the shot from the server is not one this program makes');
  const folder = path.join(root, 'shots', job.jobId, 'shot-' + job.part);
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  const characters = [];
  for (const [index, one] of (job.characters || []).entries()) {
    const images = [];
    for (const file of one.files || []) {
      if (!EXTENSION[file.mime] || !/^ref[1-3]$/.test(file.kind)) continue;
      const name = 'c' + (index + 1) + '-' + file.kind + '.' + EXTENSION[file.mime];
      await fetchFile(one.id, 0, file.kind, file.size, path.join(folder, name));
      images.push(name);
    }
    characters.push({ name: one.name, details: one.details, images });
  }
  fs.writeFileSync(path.join(folder, 'shot.json'), JSON.stringify({ title: job.title, shot: job.part, shots: job.parts, seconds: job.seconds, fps: job.fps, width: job.width, height: job.height,
    action: job.action, say: job.say, form: job.form, quality: job.quality === 'high' ? 'high' : 'low', characters }, null, 2));
  say('shot ' + job.part + ' of ' + job.parts + ': ' + String(job.action).slice(0, 80));
  const [program, ...args] = shotMaker(), about = { jobId: job.jobId, part: job.part };
  let lost = false, cut = null, child, last = '';
  const beat = async () => {
    try {
      let text = '';
      try { text = fs.readFileSync(path.join(folder, 'progress.txt'), 'utf8').trim().slice(0, 200); } catch { /* the maker wrote none */ }
      const reply = await call('shot-progress', { ...about, text: text || 'making the clip' });
      if (!reply.ok) { lost = true; child.kill(); }
    } catch (e) {
      if (e.stop) { cut = e; lost = true; child.kill(); } else say('the server is not answering: ' + e.message);
    }
  };
  const timer = setInterval(beat, +process.env.FARM_BEAT_MS || 60000);
  let code;
  try {
    code = await new Promise(resolve => {
      child = spawn(program, [...args, folder], { stdio: ['ignore', 'inherit', 'pipe'] });
      child.stderr.on('data', data => { process.stderr.write(data); last = (last + data).slice(-600); });
      child.on('error', e => { last = e.message; resolve(1); });
      child.on('close', resolve);
    });
  } finally { clearInterval(timer); }
  if (cut) throw cut;
  if (lost) { say('this shot is no longer ours; stopped'); return; }
  const raw = path.join(folder, 'raw.mp4'), clip = path.join(folder, 'clip.mp4');
  let why = code ? 'The shot maker stopped: ' + (last.trim().split('\n').pop() || 'no reason given') : !fs.existsSync(raw) || !fs.statSync(raw).size ? 'The shot maker wrote no raw.mp4.' : '';
  if (!why) {
    // Every clip gets the same size, rate, length and coding, so the app can join them without making them again.
    const size = 'scale=' + job.width + ':' + job.height + ':force_original_aspect_ratio=increase,crop=' + job.width + ':' + job.height + ',setsar=1,fps=' + job.fps + ',tpad=stop_mode=clone:stop_duration=' + job.seconds;
    const finish = filter => spawnSync(ffmpegPath(), ['-y', '-loglevel', 'error', '-i', raw, '-vf', filter, '-t', String(job.seconds), '-an', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p',
      '-profile:v', 'high', '-level', '4.0', '-video_track_timescale', '90000', '-movflags', '+faststart', clip], { encoding: 'utf8' });
    // A clip made at fewer pictures a second gets the pictures in between worked out; if that fails they are repeated.
    const rate = rawRate(raw), smooth = job.fps >= 24 && rate > 0 && rate * 1.2 < job.fps;
    if (smooth) say('shot ' + job.part + ': smoothing from ' + rate + ' to ' + job.fps + ' pictures a second');
    let made = smooth ? finish('minterpolate=fps=' + job.fps + ':mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1,setpts=PTS-STARTPTS,' + size) : finish(size);
    if (smooth && (made.status !== 0 || !fs.existsSync(clip) || !fs.statSync(clip).size)) made = finish(size);
    if (made.status !== 0 || !fs.existsSync(clip) || !fs.statSync(clip).size) why = 'The clip could not be brought to size: ' + String(made.stderr || made.error?.message || '').trim().split('\n').pop();
  }
  if (why) {
    say('shot ' + job.part + ' failed: ' + why);
    await must('shot-fail', { ...about, note: why.slice(0, 300) });
    return;
  }
  let word = '';
  try { word = fs.readFileSync(path.join(folder, 'progress.txt'), 'utf8').trim().slice(0, 200); } catch { /* the maker wrote none */ }
  if (word) { say('shot ' + job.part + ': ' + word); try { await call('shot-progress', { ...about, text: word }); } catch (e) { if (e.stop) throw e; } }
  await sendFile('chunk', 'part-done', about, clip);
  say('shot ' + job.part + ': sent');
}

async function shots() {
  if (target !== 'work') throw new Error('usage: farm.js shots work [--once | --until-idle <minutes>]');
  const once = process.argv.includes('--once'), idleMax = flag('until-idle', 0) * 60000;
  say(idleMax ? `waiting for AI shots; stops after ${idleMax / 60000} minutes with none` : 'waiting for AI shots; stop with Ctrl+C');
  for (let last = 0, quiet = Date.now(); ; ) {
    if (Date.now() - last > 60000) { await must('health', health()); last = Date.now(); }
    const reply = await call('shot-next');
    if (!reply.ok) throw new Error(reply.note || reply.code);
    if (reply.data?.part) {
      await makeShot(reply.data);
      last = 0;
      quiet = Date.now();
    } else if (once) return say(reply.note || 'no shot is waiting');
    if (once) return;
    if (idleMax && Date.now() - quiet > idleMax) return say('no shot is waiting; stopped');
    if (!reply.data?.part) await wait(IDLE);
  }
}

async function video() {
  if (target !== 'progress') throw new Error('usage: farm.js video progress <percent> <minutes left> "step" | video progress clear');
  await must('video-progress', { text: process.argv[4] === 'clear' ? '' : progressLine(4) });
}

async function design() {
  const rest = process.argv[4];
  if (target === 'next') return designNext();
  if (target === 'get') return designGet(rest);
  if (target === 'list') return designList();
  if (target === 'motions') return designMotions();
  if (rest && target === 'models') {
    const at = path.resolve(root, rest), { id, version } = brief(at);
    const reply = await must('design-next');
    if (reply.id !== id || reply.version !== version) throw new Error('this laptop now holds another design');
    return ownerModels(reply, at);
  }
  const folder = path.resolve(rest || '');
  if (rest && target === 'send') return designSend(folder);
  if (rest && target === 'progress') {
    const { id, version } = brief(folder);
    return void await must('design-progress', { id, version, text: progressLine(5) });
  }
  throw new Error('usage: farm.js design next [--wait] | progress <folder> <percent> <minutes left> "step" | send <folder> | list | get <name> | motions | models <folder>');
}

const commands = { setup, render, design, trial, shots, video, work: () => work(process.argv.includes('--once')), health: async () => { const h = health(); say((await call('health', h)).note); console.log(h); } };
(commands[command] || (async () => { throw new Error('commands: setup, health, work, render, design, trial, shots, video'); }))().catch(e => { console.error(e.message); process.exitCode = 1; });
