// Films a cartoon video folder with motion blur.
//   node cartoon/render.js <folder>                 films <folder>/out/video.mp4
//   node cartoon/render.js <folder> 1.3,5.6         saves stills at those seconds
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
const FPS = 60, SUB = +process.env.CARTOON_SUB || 8, stills = process.argv[3] ? process.argv[3].split(',').map(Number) : null;
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  // The page loads its library as modules, so it is served from this computer only.
  const server = http.createServer((q, r) => {
    const f = path.join(root, path.normalize(decodeURIComponent(q.url.split('?')[0])));
    if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'finance-videos-3d-')), portFile = path.join(profile, 'DevToolsActivePort');
  const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', '--enable-gpu', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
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
    await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/${path.relative(root, folder).split(path.sep).join('/')}/scene.html` });
    let ready = false; for (let i = 0; i < 200 && !(ready = await js('!!window.ready')); i++) await wait(100);
    if (!ready) throw new Error('the scene did not load');
    const has = await js('window.effects || []'), missing = NEEDED.filter(e => !has.includes(e));
    if (missing.length) throw new Error('not filmed, the scene does not use: ' + missing.join(', '));
    const SECONDS = await js('window.seconds');
    console.log('drawing with', await js(`(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); })()`));
    const shot = async t => { await js(`seek(${t})`); return Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 96 })).data, 'base64'); };
    if (stills) { for (const t of stills) fs.writeFileSync(path.join(out, `still-${t}.jpg`), await shot(t)); return; }
    let wav = path.join(folder, 'audio.wav');
    if (!fs.existsSync(wav)) { wav = path.join(out, 'sfx.wav'); require(path.join(folder, 'sound.js'))(wav, SECONDS); }
    const ff = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS * SUB), '-i', 'pipe:0', '-i', wav,
      '-vf', `tmix=frames=${SUB},select='eq(mod(n,${SUB}),${SUB - 1})',setpts=N/(${FPS}*TB),` + 'scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p', '-r', String(FPS), '-c:v', 'libx264', '-preset', 'medium', '-crf', '18',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', path.join(out, 'video.mp4')], { stdio: ['pipe', 'ignore', 'inherit'] });
    const done = new Promise((r, j) => ff.on('close', c => c ? j(new Error('ffmpeg ' + c)) : r()));
    const started = Date.now();
    // motion blur: each picture is the mean of 4 moments across half of its time
    for (let f = 0; f < FPS * SECONDS; f++) for (let k = 0; k < SUB; k++) { if (!ff.stdin.write(await shot(f / FPS + k / (SUB * 2 * FPS)))) await new Promise(r => ff.stdin.once('drain', r)); }
    ff.stdin.end(); await done;
    console.log(`filmed ${FPS * SECONDS} frames in ${Math.round((Date.now() - started) / 1000)} s`);
  } finally {
    chrome.kill(); server.close(); await wait(500);
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}
    process.exit(process.exitCode || 0);
  }
})().catch(e => { console.error(e.message); process.exitCode = 1; });
