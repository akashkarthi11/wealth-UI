// The cartoon kit. Every cartoon video is made with ten effects; nine are here, motion blur is in render.js.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';

export const W = 1920, H = 1080, V = THREE.Vector3;
// each effect notes itself in window.effects when a scene uses it; render.js reads the list
const used = new Set();
const use = name => { used.add(name); window.effects = [...used]; };

// ---------- procedural modelling: shapes built by code ----------
export const ramp = new THREE.DataTexture(new Uint8Array([135, 150, 215, 255]), 4, 1, THREE.RedFormat); ramp.needsUpdate = true;
export const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...extra });
const ink = new THREE.MeshBasicMaterial({ color: 0x140f24, side: THREE.BackSide });
ink.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.022;'); };
export function mesh(geo, mat, parent, pos = [0, 0, 0], outline = true) {
  use('procedural modelling');
  const m = new THREE.Mesh(geo, typeof mat === 'number' ? toon(mat) : mat);
  m.position.set(...pos); m.castShadow = true; m.receiveShadow = true;
  if (outline) m.add(new THREE.Mesh(geo, ink));
  parent.add(m); return m;
}
export const ball = (r, c, p, pos, s, o) => { const m = mesh(new THREE.SphereGeometry(r, 32, 24), c, p, pos, o); if (s) m.scale.set(...s); return m; };
export const group = (parent, pos = [0, 0, 0]) => { const g = new THREE.Group(); g.position.set(...pos); parent.add(g); return g; };
// a limb piece hanging down from its joint, thicker at the top
export function limb(parent, r1, r2, len, color) {
  const pts = [new THREE.Vector2(.001, -len - r2)];
  for (let a = -80; a <= 0; a += 20) pts.push(new THREE.Vector2(r2 * Math.cos(a * Math.PI / 180), -len + r2 * Math.sin(a * Math.PI / 180)));
  for (let a = 0; a <= 80; a += 20) pts.push(new THREE.Vector2(r1 * Math.cos(a * Math.PI / 180), r1 * Math.sin(a * Math.PI / 180)));
  pts.push(new THREE.Vector2(.001, r1));
  return mesh(new THREE.LatheGeometry(pts, 24), color, parent);
}
export const flat = c => new THREE.MeshBasicMaterial({ color: c });
// a lock of hair: a tapered tube along a curve, thick at the root and pointed at the tip
export function lock(parent, color, points, r) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new V(...p))), N = 14, S = 10;
  const geo = new THREE.TubeGeometry(curve, N, r, S, false), pos = geo.attributes.position, c = new V(), v = new V();
  for (let i = 0; i <= N; i++) { curve.getPointAt(i / N, c); const k = Math.max(.04, 1 - Math.pow(i / N, 1.6));
    for (let j = 0; j <= S; j++) { const n = i * (S + 1) + j; v.fromBufferAttribute(pos, n).sub(c).multiplyScalar(k).add(c); pos.setXYZ(n, v.x, v.y, v.z); } }
  geo.computeVertexNormals(); return mesh(geo, color, parent);
}
export const lathe = (parent, pts, color, pos, flatZ = 1, o) => { const m = mesh(new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(p => new THREE.Vector2(...p))).getPoints(36), 40), color, parent, pos, o); m.scale.z = flatZ; return m; };
export const tube = (parent, color, points, r) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new V(...p))), 32, r, 12, false), color, parent);

// ---------- procedural textures: pictures painted by code ----------
let tseed = 11; export const tr = () => (tseed = (tseed * 16807) % 2147483647) / 2147483647;
export function paint(size, draw, rx = 1, ry = 1) {
  use('procedural textures');
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t;
}
export const css = c => '#' + c.toString(16).padStart(6, '0');
export const speckle = (g, n, size, light, dark) => { for (let i = 0; i < n; i++) { g.fillStyle = tr() > .5 ? light : dark; g.fillRect(tr() * size, tr() * size, 2, 2); } };

// ---------- emissive materials: things that give off light ----------
export function emissive(color, light, strength = 1) { use('emissive materials'); return toon(color, { emissive: light, emissiveIntensity: strength * 1.8 }); }

// ---------- exponential fog ----------
export function fog(scene, color, density) { use('exponential fog'); scene.fog = new THREE.FogExp2(color, density); return scene.fog; }

// ---------- planar reflection: a mirror under a floor that lets part of it through ----------
export function mirrorFloor(scene, map, { size = 200, opacity = .72 } = {}) {
  use('planar reflection');
  const mirror = new Reflector(new THREE.PlaneGeometry(size, size), { textureWidth: W, textureHeight: H, multisample: 4, color: 0x808080 });
  mirror.rotation.x = -Math.PI / 2; mirror.position.y = -.004; scene.add(mirror);
  const floor = mesh(new THREE.PlaneGeometry(size, size), toon(0xffffff, { map, transparent: true, opacity }), scene, [0, 0, 0], false);
  floor.rotation.x = -Math.PI / 2; floor.castShadow = false;
  return floor;
}

// ---------- GPU instancing: one shape drawn many times in a single call ----------
// place(i, object) sets position, rotation and scale, and may return a colour. set(i, place) moves one later.
export function instances(parent, geo, mat, count, place) {
  use('GPU instancing');
  const m = new THREE.InstancedMesh(geo, mat, count), o = new THREE.Object3D(), c = new THREE.Color();
  m.set = (i, fn) => { o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1); const color = fn(o, i); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (color !== undefined) m.setColorAt(i, c.set(color)); m.instanceMatrix.needsUpdate = true; };
  for (let i = 0; i < count; i++) m.set(i, obj => place(i, obj));
  m.frustumCulled = false; parent.add(m); return m;
}

// ---------- baked lighting: shade painted once into each shape, and soft patches on the ground ----------
const c01 = x => Math.min(1, Math.max(0, x));
export function bake(scene, skip = []) {
  use('baked lighting');
  scene.updateMatrixWorld(true);
  scene.traverse(m => {
    if (!m.isMesh || m.isInstancedMesh || skip.includes(m) || !(Array.isArray(m.material) ? m.material : [m.material]).every(x => x.isMeshToonMaterial)) return;
    const g = m.geometry, pos = g.attributes.position, nor = g.attributes.normal, col = new Float32Array(pos.count * 3), v = new V(), n = new V(), nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
    g.computeBoundingBox(); const bb = g.boundingBox, h = Math.max(.001, bb.max.y - bb.min.y);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i); const up = (v.y - bb.min.y) / h; v.applyMatrix4(m.matrixWorld); n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      const k = (1 - .24 * c01(-n.y)) * (.9 + .1 * c01(up * 2)) * (.74 + .26 * c01(v.y / (v.z < -8 ? 4.5 : .7)));
      col[i * 3] = col[i * 3 + 1] = k; col[i * 3 + 2] = Math.min(1, k * 1.06);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const x of Array.isArray(m.material) ? m.material : [m.material]) { x.vertexColors = true; x.needsUpdate = true; }
  });
}
let blob;
export function groundShadow(scene, x, z, w, d) {
  blob ||= paint(128, (g, n) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(30,10,40,.62)'); r.addColorStop(1, 'rgba(30,10,40,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, .012, z); scene.add(m); return m;
}

// ---------- bloom and colour grade ----------
const Grade = {
  uniforms: { tDiffuse: { value: null }, shadows: { value: new THREE.Color(0x3a4a8c) }, lights: { value: new THREE.Color(0xc89a70) }, amount: { value: .3 }, contrast: { value: 1.07 }, saturation: { value: 1.1 }, vignette: { value: .22 } },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
  // shadows lean cool and bright parts lean warm (soft-light blend), then a darker edge
  fragmentShader: 'uniform sampler2D tDiffuse; uniform vec3 shadows; uniform vec3 lights; uniform float amount; uniform float contrast; uniform float saturation; uniform float vignette; varying vec2 u; void main(){ vec3 c = texture2D(tDiffuse, u).rgb; float l = dot(c, vec3(.2126,.7152,.0722)); c = mix(vec3(l), c, saturation); c = clamp((c - .5) * contrast + .5, 0., 1.); vec3 s = mix(shadows, lights, smoothstep(.15, .8, l)); c = mix(c, (1. - 2. * s) * c * c + 2. * s * c, amount); c *= 1. - vignette * smoothstep(.4, .85, distance(u, vec2(.5))); gl_FragColor = vec4(c, 1.); }',
};
export function composer(renderer, scene, camera, { strength = .36, radius = .45, threshold = 1 } = {}) {
  use('bloom'); use('colour grade');
  const c = new EffectComposer(renderer);
  c.renderTarget1.samples = c.renderTarget2.samples = 4;
  c.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), strength, radius, threshold), grade = new ShaderPass(Grade);
  c.addPass(bloom); c.addPass(new OutputPass()); c.addPass(grade);
  return { render: () => c.render(), bloom, grade: grade.uniforms };
}

// ---------- smooth movement ----------
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), prog = (t, a, b) => clamp((t - a) / (b - a));
export const ease = x => x * x * (3 - 2 * x), mix = (a, b, x) => a + (b - a) * x;
// keys: [time, value]; value is a number or a list. The curve flows through the keys and rests only where a value is held or turns back.
export function track(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  let i = 1; while (i < keys.length && t >= keys[i][0]) i++;
  if (i === keys.length) return keys.at(-1)[1];
  const t0 = keys[i - 1][0], t1 = keys[i][0], d = t1 - t0, u = (t - t0) / d, u2 = u * u, u3 = u2 * u, list = Array.isArray(keys[0][1]);
  const at = k => {
    const val = j => list ? keys[j][1][k] : keys[j][1];
    const slope = j => { if (j <= 0 || j >= keys.length - 1) return 0; const a = (val(j) - val(j - 1)) / (keys[j][0] - keys[j - 1][0]), b = (val(j + 1) - val(j)) / (keys[j + 1][0] - keys[j][0]); return a * b <= 0 ? 0 : 2 * a * b / (a + b); };
    return (2 * u3 - 3 * u2 + 1) * val(i - 1) + (u3 - 2 * u2 + u) * d * slope(i - 1) + (-2 * u3 + 3 * u2) * val(i) + (u3 - u2) * d * slope(i);
  };
  return list ? keys[0][1].map((_, k) => at(k)) : at();
}
// a value that follows its target like a spring, so it overshoots a little and settles; worked out once for the film's length, read by time
export const HZ = 240;
export function springs(target, freq, damp, seconds) {
  const N = Math.ceil(HZ * (seconds + 1)), first = target(0), out = [first.slice()], x = first.slice(), vel = x.map(() => 0);
  for (let f = 1; f < N; f++) { const goal = target(f / HZ);
    for (let k = 0; k < x.length; k++) { const w = 2 * Math.PI * freq[k]; vel[k] += (w * w * (goal[k] - x[k]) - 2 * damp[k] * w * vel[k]) / HZ; x[k] += vel[k] / HZ; }
    out.push(x.slice()); }
  return t => { const p = clamp(t * HZ, 0, N - 2), i = Math.floor(p), u = p - i; return out[i].map((v, k) => mix(v, out[i + 1][k], u)); };
}
