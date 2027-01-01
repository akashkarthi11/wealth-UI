// Films a cartoon video folder with motion blur.
//   node cartoon/render.js <folder>                 films <folder>/out/video.mp4
//   node cartoon/render.js <folder> 1.3,5.6         saves stills at those seconds
//   RENDER_W=3840 node cartoon/render.js <folder>    4K, for a scene that reads ?w=
//   RENDER_PARTS=2 ...   films 2 slices side by side and joins them; RENDER_SECONDS and RENDER_OUT make short tests
// Two computers: each films one half, the second file is copied into the first one's out folder, then they are joined:
//   node cartoon/render.js <folder> --part 1/2 --4k --blur 4      (the other computer: --part 2/2)
//   node cartoon/render.js <folder> --join 2
// --fps 24 films 24 pictures a second; it can be 2 (a quick draft, no motion blur), 12, 24, 30 or 60 (the usual).
// --sound writes out/sfx.wav only; --no-sound never runs sound.js. RENDER_LOCKED=1 (a scene sent by farm.js) keeps Chrome off the internet.
// RENDER_CHROME_FLAGS adds Chrome flags (space between them), for a computer whose graphics card Chrome does not find by itself.
// The folder holds scene.html, which sets window.seek(seconds), window.seconds and window.ready.
// Sound: <folder>/audio.wav if there is one, else <folder>/sound.js (module.exports = (file, seconds) => writes a wav).
// It refuses a scene that does not use every effect of the kit.
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http');
const { spawn } = require('child_process');
// FFMPEG and CHROME can name other programs; else the npm copy or the usual places are used
const own = path.join(__dirname, '..', 'bin', 'ffmpeg.exe');
const ffmpeg = process.env.FFMPEG || (fs.existsSync(own) ? own : null) || (() => { try { return require('../node_modules/@ffmpeg-installer/ffmpeg').path; } catch { return 'ffmpeg'; } })();
const root = path.join(__dirname, '..');
const folder = path.resolve(process.argv[2] || '');
if (!process.argv[2] || !folder.startsWith(root + path.sep) || !fs.existsSync(path.join(folder, 'scene.html'))) { console.error('usage: node cartoon/render.js <folder with scene.html> [seconds,seconds]'); process.exit(1); }
const NEEDED = ['procedural modelling', 'procedural textures', 'emissive materials', 'baked lighting', 'exponential fog', 'planar reflection', 'GPU instancing', 'bloom', 'colour grade'];
const CHROME = process.env.CHROME || ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(p => require('fs').existsSync(p));
const out = path.join(folder, 'out'); fs.mkdirSync(out, { recursive: true });
// the same settings as words on the command line, for people who do not set variables
const flag = name => { const i = process.argv.indexOf('--' + name); return i < 0 ? null : process.argv[i + 1] || ''; };
if (process.argv.includes('--4k')) process.env.RENDER_W = '3840';
if (flag('part')) { const [i, n] = flag('part').split('/').map(Number); if (!(i >= 1 && i <= n)) { console.error('--part is written like 1/2'); process.exit(1); } process.env.RENDER_PART = (i - 1) + '/' + n; }
const JOIN = +flag('join') || 0;
const SOUND_ONLY = process.argv.includes('--sound'), NO_SOUND = process.argv.includes('--no-sound'), LOCKED = process.env.RENDER_LOCKED === '1';
const WIDTH = +process.env.RENDER_W || 1920;
const RATES = [2, 12, 24, 30, 60], FPS = flag('fps') === null ? 60 : +flag('fps');
if (!RATES.includes(FPS)) { console.error('--fps can be ' + RATES.join(', ')); process.exit(1); }
// a draft at 2 pictures a second is not blurred; the blur never covers more time than it does at 24
const SUB = FPS < 12 ? 1 : +flag('blur') || +process.env.CARTOON_SUB || 8, SHUTTER = 1 / (2 * Math.max(FPS, 24)), stills = process.argv[3] && !process.argv[3].startsWith('--') ? process.argv[3].split(',').map(Number) : null;
// a slice is "2/3": the third of three
const PARTS = +process.env.RENDER_PARTS || 1, PART = process.env.RENDER_PART ? process.env.RENDER_PART.split('/').map(Number) : null, NAME = path.basename(process.env.RENDER_OUT || 'video.mp4');
const partFile = i => path.join(out, `part-${i}-${NAME}`);
const wait = ms => new Promise(r => setTimeout(r, ms));

const run = (cmd, args, opt) => new Promise((r, j) => spawn(cmd, args, opt).on('close', c => c ? j(new Error(path.basename(cmd) + ' ' + c)) : r()));
// joins the slices and adds the sound, without encoding the picture again
async function join(n) {
  const list = path.join(out, `parts-${NAME}.txt`), own = path.join(folder, 'audio.wav'), sound = fs.existsSync(own) ? own : path.join(out, 'sfx.wav');
  const parts = Array.from({ length: n }, (_, i) => partFile(i)), missing = [...parts, sound].filter(p => !fs.existsSync(p));
  if (missing.length) throw new Error('not joined, these files are missing: ' + missing.join(', '));
  fs.writeFileSync(list, parts.map(p => `file '${p.split(path.sep).join('/')}'`).join('\n'));
  await run(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-i', sound, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', path.join(out, NAME)], { stdio: 'inherit' });
  for (const p of [...parts, list]) fs.unlinkSync(p);
  console.log('joined ' + n + ' slices into ' + path.join(out, NAME));
}
// starts one renderer for each slice on this computer, then joins them
async function together() {
  const started = Date.now();
  await Promise.all(Array.from({ length: PARTS }, (_, i) => run(process.execPath, [__filename, folder, '--blur', String(SUB), '--fps', String(FPS)], { stdio: 'inherit', env: { ...process.env, RENDER_PART: i + '/' + PARTS } })));
  await join(PARTS);
  console.log(`${PARTS} slices filmed and joined in ${Math.round((Date.now() - started) / 1000)} s`);
}

(JOIN ? join(JOIN) : PARTS > 1 && !PART && !stills ? together() : (async () => {
  // The page loads its library as modules, so it is served from this computer only.
  const server = http.createServer((q, r) => {
    const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0])));
    if (!f.startsWith(root + path.sep) || (LOCKED && !/\.(html|js)$/.test(f)) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'finance-videos-3d-')), portFile = path.join(profile, 'DevToolsActivePort');
  const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', '--enable-gpu', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), ...(process.env.RENDER_CHROME_FLAGS || '').split(' ').filter(f => /^--[a-z0-9=,-]+$/i.test(f)), ...(LOCKED ? ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] : []), `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  try {
    let port = ''; for (let i = 0; i < 300 && !port; i++) { await wait(50); try { port = fs.readFileSync(portFile, 'utf8').split('\n')[0].trim(); } catch {} }
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
    let id = 0; const open = new Map();
    ws.onmessage = m => { const d = JSON.parse(m.data);
      if (d.method === 'Runtime.exceptionThrown') console.log('PAGE', d.params.exceptionDetails.exception?.description);
      if (d.method === 'Runtime.consoleAPICalled' && d.params.type !== 'log') console.log('PAGE', d.params.args.map(a => a.value || a.description).join(' ').slice(0, 300));
      if (open.has(d.id)) { const [r, j] = open.get(d.id); open.delete(d.id); d.error ? j(new Error(d.error.message)) : r(d.result); } };
    const send = (method, params = {}) => new Promise((r, j) => { const n = ++id; open.set(n, [r, j]); ws.send(JSON.stringify({ id: n, method, params })); });
    const js = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;
    await send('Runtime.enable'); await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: WIDTH * 9 / 16, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/${path.relative(root, folder).split(path.sep).join('/')}/scene.html?w=${WIDTH}` });
    let ready = false; for (let i = 0; i < 1800 && !(ready = await js('!!window.ready')); i++) await wait(100);
    if (!ready) throw new Error('the scene did not load');
    const has = await js('window.effects || []'), missing = await js(`window.look === 'realistic'`) ? [] : NEEDED.filter(e => !has.includes(e));  // the ten effects are the cartoon look's rule
    if (missing.length) throw new Error('not filmed, the scene does not use: ' + missing.join(', '));
    const SECONDS = +process.env.RENDER_SECONDS || await js('window.seconds');
    console.log('drawing with', await js(`(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); })()`));
    const shot = async t => { await js(`seek(${t})`); return Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 96 })).data, 'base64'); };
    if (stills) { for (const t of stills) fs.writeFileSync(path.join(out, `still-${t}.jpg`), await shot(t)); return; }
    let wav = path.join(folder, 'audio.wav');
    if (SOUND_ONLY) { if (!fs.existsSync(wav)) require(path.join(folder, 'sound.js'))(path.join(out, 'sfx.wav'), SECONDS); return; }
    if (!NO_SOUND && !fs.existsSync(wav) && (!PART || PART[0] === 0)) { wav = path.join(out, 'sfx.wav'); require(path.join(folder, 'sound.js'))(wav, SECONDS); }
    const ff = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS * SUB), '-i', 'pipe:0', ...(PART ? [] : ['-i', wav]),
      '-vf', (SUB > 1 ? `tmix=frames=${SUB},select='eq(mod(n,${SUB}),0)',` : '') + `setpts=N/(${FPS}*TB),` + 'scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p', '-r', String(FPS), '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', ...(PART ? [] : ['-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart']), PART ? partFile(PART[0]) : path.join(out, NAME)], { stdio: ['pipe', 'ignore', 'inherit'] });
    const done = new Promise((r, j) => ff.on('close', c => c ? j(new Error('ffmpeg ' + c)) : r()));
    const started = Date.now();
    // motion blur: each picture is the mean of SUB moments across half of its time
    const total = Math.round(FPS * SECONDS), from = PART ? Math.floor(total * PART[0] / PART[1]) : 0, to = PART ? Math.floor(total * (PART[0] + 1) / PART[1]) : total;
    for (let f = from; f < to; f++) for (let k = 0; k < SUB; k++) { { const picture = await shot(f / FPS + k * SHUTTER / SUB);
      if (f === from && !k && SUB > 1) ff.stdin.write(picture);  // ffmpeg's tmix loses one picture at the start
      if (!ff.stdin.write(picture)) await new Promise(r => ff.stdin.once('drain', r)); } }
    ff.stdin.end(); await done;
    console.log(`filmed ${to - from} frames in ${Math.round((Date.now() - started) / 1000)} s`);
    if (PART) console.log('this slice is ' + partFile(PART[0]));
  } finally {
    chrome.kill(); server.close(); await wait(500);
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
    process.exit(process.exitCode || 0);
  }
})()).catch(e => { console.error(e.message); process.exitCode = 1; });
