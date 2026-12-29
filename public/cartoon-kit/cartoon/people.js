// Cartoon people: build one with person({...}, parent); move it with pose() and mood().
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { V, toon, mesh, ball, group, limb, flat, lock, lathe, tube, paint, css, speckle } from './fx.js';

const weave = (color, rx = 3, ry = 3) => toon(0xffffff, { map: paint(256, (g, n) => { g.fillStyle = css(color); g.fillRect(0, 0, n, n);
  for (let i = 0; i < n; i += 4) { g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(i, 0, 1.5, n); g.fillStyle = 'rgba(0,0,0,.09)'; g.fillRect(0, i, n, 1.5); }
  speckle(g, 900, n, 'rgba(255,255,255,.08)', 'rgba(0,0,0,.08)'); }, rx, ry) });
const saree = color => toon(0xffffff, { map: paint(256, (g, n) => { g.fillStyle = css(color); g.fillRect(0, 0, n, n);
  for (let i = 0; i < n; i += 4) { g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(0, i, n, 1.5); }
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) { const cx = x * 64 + 32 + (y % 2) * 32, cy = y * 64 + 32; g.fillStyle = '#f7c531';
    for (let p = 0; p < 4; p++) { g.beginPath(); g.ellipse(cx % n + Math.cos(p * 1.571) * 7, cy + Math.sin(p * 1.571) * 7, 5, 3, p * 1.571, 0, 7); g.fill(); } } }, 4, 2) });

export function person(o, parent) {
  const shirtColor = o.shirt, pantsColor = o.pants;
  o = { ...o, shirt: weave(shirtColor), pants: weave(pantsColor, 2, 2), skirt: o.skirt && (o.style === 'bun' ? saree(o.skirt) : weave(o.skirt, 6, 3)), drape: o.drape && saree(o.drape),
    sleeve: o.sleeve === shirtColor ? undefined : o.sleeve, sleeveShirt: o.sleeve === shirtColor };
  if (o.sleeveShirt) o.sleeve = o.shirt;
  const root = new THREE.Group(); parent.add(root);
  const body = group(root);
  const hips = group(body, [0, 1.45, 0]);
  ball(.26, o.pants, hips, [0, 0, 0], [1.08, .8, .78], false);
  const torso = group(hips);
  lathe(torso, [[.001, -.03], [.26, 0], [.25, .24], [.31, .48], [.37, .7], [.33, .86], [.19, .95], [.001, .97]], o.shirt, [0, 0, 0], .68);
  if (!o.skirt) { mesh(new THREE.CylinderGeometry(.268, .268, .085, 36), 0x2a1c22, torso, [0, .03, 0]).scale.z = .72; mesh(new RoundedBoxGeometry(.11, .08, .03, 2, .01), 0xf5c542, torso, [0, .03, .2], false); }
  if (o.zip) {                                        // open jacket over a T-shirt, with collar and pockets
    mesh(new RoundedBoxGeometry(.17, .7, .05, 3, .024), 0xfff4e0, torso, [0, .5, .222]);
    for (const s of [-1, 1]) { tube(torso, o.zip, [[s * .1, .14, .235], [s * .11, .5, .262], [s * .12, .8, .235]], .018); const p = mesh(new RoundedBoxGeometry(.13, .035, .04, 2, .015), 0x0c7d6c, torso, [s * .18, .32, .19], false); p.rotation.z = s * .35; }
  }
  if (o.collar) for (const s of [-1, 1]) { const c = mesh(new THREE.ConeGeometry(.09, .2, 4), o.collar, torso, [s * .11, .9, .17]); c.rotation.set(.5, 0, s * 2.25); c.scale.z = .35; }
  if (o.placket) for (let i = 0; i < 4; i++) ball(.022, 0xffffff, torso, [0, .25 + i * .17, i > 2 ? .235 : .225 + i * .01], null, false);
  const pallu = group(torso, [0, .93, 0]), inner = group(pallu, [0, -.93, 0]);
  if (o.sash) {                                       // saree pallu over the shoulder, with a gold border
    const zari = toon(o.sash, { emissive: o.sash, emissiveIntensity: .18 });
    for (const [dx, c, r] of [[0, o.drape, .1], [-.085, zari, .028], [.085, zari, .028]]) tube(inner, c, [[.22 + dx, .02, .17], [.02 + dx, .38, .25], [-.2 + dx, .72, .23], [-.27 + dx, .93, .03], [-.24 + dx, .7, -.22], [-.2 + dx, .25, -.2]], r);
  }
  if (o.skirt) {                                      // veshti or saree skirt
    lathe(hips, [[.5, -1.27], [.43, -.95], [.35, -.55], [.29, -.15], [.265, .08]], o.skirt, [0, 0, 0], .72);
    for (const [r, y] of [[.5, -1.25], [.475, -1.15]]) { const b = mesh(new THREE.TorusGeometry(r - .004, .022, 8, 48), o.border, hips, [0, y, 0], false); b.rotation.x = Math.PI / 2; b.scale.y = .72; }
    tube(hips, o.border, [[.05, .06, .2], [.08, -.5, .25], [.11, -1.25, .36]], .016);
  }
  mesh(new THREE.CylinderGeometry(.095, .11, .2, 24), o.skin, torso, [0, 1.02, 0]);
  const head = group(torso, [0, 1.08, 0]);
  // one smooth head: round on top, narrowing to a chin
  lathe(head, [[.001, -.015], [.11, .005], [.22, .075], [.31, .19], [.355, .33], [.35, .49], [.29, .62], [.17, .7], [.001, .73]], o.skin, [0, 0, 0], .95);
  for (const s of [-1, 1]) { ball(.085, o.skin, head, [s * .355, .31, 0], [.55, 1.05, .8]); ball(.04, o.shade, head, [s * .385, .31, .025], [.5, 1, .6], false); }
  const eyes = [], brows = [];
  for (const s of [-1, 1]) {
    const eye = group(head, [s * .14, .355, .308]); eye.rotation.y = s * .2; group(eye); eye.userData.k = .9;
    ball(.098, flat(0xfffdfb), eye, [0, 0, 0], [1, 1.12, .42], false);
    ball(.067, flat(o.iris), eye, [-s * .01, -.008, .028], [1, 1.1, .35], false);
    ball(.036, flat(0x140a18), eye, [-s * .01, -.008, .047], [1, 1.12, .3], false);
    ball(.019, flat(0xffffff), eye, [.022, .03, .06], [1, 1, .4], false); ball(.009, flat(0xffffff), eye, [-.025, -.032, .058], [1, 1, .4], false);
    const lash = mesh(new THREE.TorusGeometry(.102, o.lash || .016, 8, 28, Math.PI * .86), flat(0x1c1020), eye, [0, .006, .02], false); lash.rotation.z = Math.PI * .07; lash.scale.y = 1.12;
    eyes.push(eye);
    const brow = mesh(new THREE.TorusGeometry(.14, .02, 8, 20, Math.PI * .36), flat(o.brow || o.hair), head, [s * .14, .51, .335], false);
    brow.geometry.rotateZ(Math.PI * .32); brow.geometry.translate(0, -.135, 0); brows.push(brow);
    ball(.055, flat(o.blush), head, [s * .215, .22, .272], [1.15, .6, .25], false).rotation.y = s * .65;
  }
  ball(.042, o.shade, head, [0, .25, .34], [.9, .9, 1.15], false);
  const smile = mesh(new THREE.TorusGeometry(.085, .014, 8, 24, Math.PI * .72), flat(o.lip), head, [0, .17, .318], false);
  smile.geometry.rotateZ(Math.PI * .14); smile.rotation.z = Math.PI;
  const open = ball(.06, flat(0x45101c), head, [0, .13, .3], [1.1, 1.1, .4], false);
  if (o.glasses) { const gm = flat(0x3a2c30); for (const s of [-1, 1]) { const r = mesh(new THREE.TorusGeometry(.118, .01, 8, 36), gm, head, [s * .14, .355, .385], false); r.scale.set(1.08, .95, 1); tube(head, gm, [[s * .26, .37, .385], [s * .36, .38, .2], [s * .39, .34, .02]], .008); } tube(head, gm, [[-.025, .38, .39], [0, .395, .4], [.025, .38, .39]], .008); }
  if (o.moustache) for (const s of [-1, 1]) lock(head, o.moustache, [[0, .215, .365], [s * .07, .215, .375], [s * .15, .165, .325]], .03);
  if (o.style === 'bun') ball(.03, flat(0xd8204c), head, [0, .52, .345], null, false);
  // hair
  const hair = group(head);
  const cap = (tilt, r, y, z) => { const m = mesh(new THREE.SphereGeometry(r, 40, 24, 0, Math.PI * 2, 0, Math.PI * .52), o.hair, head, [0, y, z]); m.rotation.x = tilt; return m; };
  if (o.style === 'spiky') {
    cap(-.5, .382, .39, -.02);
    for (let i = 0; i < 9; i++) { const u = (i - 4) / 4, x = u * .27; lock(hair, o.hair, [[x * .8, .66 - u * u * .05, .08], [x * 1.05 + .04, .8 - u * u * .09, .27], [x * 1.2 + .15, .7 - u * u * .13, .4]], .085); }
    for (let i = 0; i < 9; i++) { const u = (i - 4) / 4; lock(hair, o.hair, [[u * .24, .68 - u * u * .07, -.05], [u * .34, .86 - u * u * .14, -.12], [u * .45 + .08, .84 - u * u * .22, -.3]], .1); }
    for (let i = 0; i < 7; i++) { const u = (i - 3) / 3; lock(hair, o.hair, [[u * .26, .5, -.26], [u * .33, .34, -.37], [u * .36, .17, -.36]], .095); }
    for (const s of [-1, 1]) lock(hair, o.hair, [[s * .32, .6, .08], [s * .385, .46, .12], [s * .355, .3, .15]], .06);
  }
  if (o.style === 'bun') {
    cap(-.62, .38, .385, -.015);
    for (const s of [-1, 1]) { lock(hair, o.hair, [[0, .735, .17], [s * .24, .66, .26], [s * .36, .46, .17], [s * .36, .26, -.02]], .075); tube(head, 0x4c4858, [[s * .02, .755, .15], [s * .2, .7, .24], [s * .33, .55, .23]], .007); }
    ball(.21, o.hair, head, [0, .34, -.38]);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; ball(.035, 0xfffdf2, head, [Math.cos(a) * .2, .34 + Math.sin(a) * .2, -.45], null, false); }
    for (const s of [-1, 1]) { ball(.038, 0xf5c542, head, [s * .37, .21, .02]); ball(.025, 0xf5c542, head, [s * .375, .15, .02], null, false); }
  }
  if (o.style === 'short') {
    cap(-.78, .38, .385, -.02);
    for (let i = 0; i < 7; i++) { const u = (i - 3) / 3; lock(hair, o.hair, [[u * .2 - .06, .68 - u * u * .05, .17], [u * .25 + .05, .755 - u * u * .08, .17], [u * .28 + .17, .69 - u * u * .11, .19]], .062); }
    for (const s of [-1, 1]) lock(hair, o.hair, [[s * .31, .58, .13], [s * .37, .44, .12], [s * .355, .29, .1]], .05);
  }
  const hand = (el, s) => {
    const h = group(el, [0, -.49, 0]); mesh(new RoundedBoxGeometry(.15, .15, .085, 4, .04), o.skin, h, [0, -.02, 0]);
    for (let i = 0; i < 4; i++) limb(group(h, [(i - 1.5) * .037, -.085, 0]), .022, .019, .085 - Math.abs(i - 1.4) * .012, o.skin);
    const th = group(h, [-s * .07, .02, .02]); th.rotation.z = -s * .8; limb(th, .028, .022, .08, o.skin);
  };
  const arm = s => {
    const sh = group(torso, [s * .37, .77, 0]); ball(.12, o.shirt, sh, [0, 0, 0], null, false);
    limb(sh, .118, .085, .46, o.shirt);
    const el = group(sh, [0, -.48, 0]); limb(el, .086, .056, .44, o.sleeve ?? o.skin);
    if (o.cuff) mesh(new THREE.CylinderGeometry(.074, .068, .08, 24), o.cuff, el, [0, -.4, 0]);
    hand(el, s);
    return { sh, el };
  };
  const leg = s => {
    const hp = group(hips, [s * .15, -.05, 0]); limb(hp, .148, .105, .62, o.pants);
    const kn = group(hp, [0, -.64, 0]); limb(kn, .108, .072, .6, o.pants);
    const ft = group(kn, [0, -.66, 0]);
    mesh(new RoundedBoxGeometry(.22, .17, .42, 5, .08), o.shoe, ft, [0, -.02, .09]); mesh(new RoundedBoxGeometry(.24, .065, .45, 2, .028), 0xfdfbf6, ft, [0, -.11, .09]);
    if (o.zip) for (let i = 0; i < 3; i++) mesh(new RoundedBoxGeometry(.12, .018, .025, 2, .008), 0xffffff, ft, [0, .07 - i * .012, .11 + i * .06], false);
    return { hp, kn };
  };
  return { root, body, hips, torso, head, hair, pallu, eyes, brows, smile, open, L: arm(-1), R: arm(1), LL: leg(-1), RL: leg(1) };
}

// pose: [hips y, lean, shoulder Lx, Lz, elbow L, shoulder Rx, Rz, elbow R, hip Lx, knee L, hip Rx, knee R, head x]
export const REST = [1.45, 0, 0, -.16, -.15, 0, .16, -.15, 0, 0, 0, 0, 0];
export const SCARED = [1.35, -.18, -1.3, -.3, -1.7, -1.3, .3, -1.7, -.15, .35, .1, .2, -.25];
export const CROUCH = [.95, .5, .7, -.5, -1.2, .7, .5, -1.2, -1.15, 1.9, -.6, 1.6, -.35];
export const JUMP = [1.45, .1, -2.4, -.5, -.5, .6, .7, -1, -1.3, 1.8, -.2, 1.4, -.1];
export const KICK = [1.45, -.62, -1, -1.1, -1.1, .9, 1, -.5, -.3, 1.7, -1.55, .05, .35];
export const LAND = [.98, .42, .1, -1.1, -.6, -.9, .6, -1.3, -1.25, 1.75, .25, 1.1, -.3];
export const HERO = [1.45, 0, 0, -.75, -1.75, -2.75, .25, -.15, -.02, 0, .12, 0, -.08];
export function pose(p, a) {
  const [y, lean, lx, lz, le, rx, rz, re, llx, lk, rlx, rk, hx] = a;
  p.hips.position.y = y; p.torso.rotation.x = lean; p.head.rotation.x = hx;
  p.L.sh.rotation.set(lx, 0, lz); p.L.el.rotation.x = le; p.R.sh.rotation.set(rx, 0, rz); p.R.el.rotation.x = re;
  p.LL.hp.rotation.x = llx; p.LL.kn.rotation.x = lk; p.RL.hp.rotation.x = rlx; p.RL.kn.rotation.x = rk;
}
export function mood(p, t, { fear = 0, angry = 0, happy = 0, talk = 0 }) {
  const b = (t + p.root.id * .37) % 3.1, blink = b < .18 ? 1 - .9 * Math.sin(Math.PI * b / .18) : 1;
  p.eyes.forEach(e => e.scale.set((1 + fear * .15) * .9, blink * (1 + fear * .2 - angry * .2) * .9, 1));
  p.brows.forEach((b, i) => { const s = i ? 1 : -1; b.rotation.z = s * (angry * .42 - fear * .34); b.position.y = .51 + fear * .045 - angry * .03; });
  const o = Math.max(fear * .9, talk);
  p.open.visible = o > .05; p.open.scale.set(1, .2 + o * 1.0, .45); p.smile.visible = o <= .05 || happy > .5;
  p.smile.rotation.z = fear > .4 ? 0 : Math.PI;
  p.eyes.forEach((e, i) => { e.rotation.y = (i ? 1 : -1) * .2 + Math.sin(t * .9 + p.root.id) * .06 + (Math.sin(t * 2.3 + p.root.id) > .8 ? .08 : 0); });
}
// how fast and how loosely each pose value follows: the body leads; arms, hands and head follow
export const FREQ = [7, 5, 4.6, 4.6, 3.6, 4.6, 4.6, 3.6, 8, 7.5, 8, 7.5, 3.4], DAMP = [.75, .65, .58, .7, .5, .58, .7, .5, .85, .8, .85, .8, .45];
export const breathe = (p, t, i) => { const q = Math.sin(t * 2.3 + i * 2.1); p.torso.scale.set(1 + q * .008, 1 + q * .016, 1 + q * .02); p.hips.position.x = Math.sin(t * .9 + i * 1.7) * .03; p.torso.rotation.z = Math.sin(t * .9 + i * 1.7) * -.025; p.head.rotation.z = Math.sin(t * 1.3 + i * 2.6) * .05; };
