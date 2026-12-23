import * as T from './vendor/three.module.min.js';
import { RINGS, BRACES, BRANDS, METALS, STONES, INLAYS, WRIST_RATIO, setMetal, setStone, setInlay, setCast, bakeAO, studioEnv, cameraLook, room } from './jewelry.js?v=3';

const $ = id => document.getElementById(id), stage = $('stage'), view = $('view'), bg = $('bg'), ctx = bg.getContext('2d');
const FINGERS = { thumb: ['엄지', 2, 3, 10.3], index: ['검지', 5, 6, 9.2], middle: ['중지', 9, 10, 9.2], ring: ['약지', 13, 14, 8.6], pinky: ['소지', 17, 18, 7.6] }; // [이름, 관절, 관절, 반지름mm]
const FIT = () => ({ size: 100, pos: 0, tilt: 0 });
const S = { tab: 'ring', brand: 'cartier', ring: 'love', brace: 'clash', finger: 'ring', metal: 'yellow', stone: 'diamond', inlay: 'pearl', fit: { ring: FIT(), brace: FIT() } };
try { const o = JSON.parse(localStorage.getItem('jewelryAR') || '{}'), ok = { tab: { ring: 1, brace: 1 }, ring: { ...RINGS, none: 1 }, brace: { ...BRACES, none: 1 }, finger: FINGERS, metal: METALS, stone: STONES, inlay: INLAYS, brand: BRANDS };
  for (const k in ok) if (Object.hasOwn(ok[k], o[k])) S[k] = o[k];
  for (const k of ['ring', 'brace']) for (const f in S.fit[k]) if (Number.isFinite(o.fit?.[k]?.[f])) S.fit[k][f] = o.fit[k][f]; } catch {}

// ---- 3D 장면. 단위는 원본 영상의 픽셀, 직교 투영
const R = new T.WebGLRenderer({ canvas: $('gl'), alpha: true, antialias: true, preserveDrawingBuffer: true });
R.toneMapping = T.CustomToneMapping;
const scene = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, .1, 100); scene.environment = studioEnv(R); scene.environmentIntensity = 1.35;
const occMat = new T.MeshBasicMaterial({ colorWrite: false }), cyl = new T.CylinderGeometry(1, 1, 1, 40, 1).rotateX(Math.PI / 2);
const shMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { s: { value: .2 } },
  vertexShader: 'varying float z;void main(){z=position.z;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying float z;uniform float s;void main(){float q=z/s;gl_FragColor=vec4(.10,.025,.012,.34*exp(-q*q)+.4*exp(-q*q*7.));gl_FragColor.a*=1.-smoothstep(.22,.5,abs(z));}' });
const open = new T.CylinderGeometry(1, 1, 1, 40, 1, true).rotateX(Math.PI / 2);
const post = cameraLook(R), level = [0, 1], draw = () => mode === 'live' ? post(scene, cam, .035, ...level) : post(scene, cam, 0);
const tiny = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); tiny.canvas.width = tiny.canvas.height = 24; room.tex.value = new T.CanvasTexture(tiny.canvas); room.tex.value.colorSpace = T.SRGBColorSpace;
function rig(ratio, sh) { // 착용 부위 하나: 제품 + 가림 원통 + 접촉 그림자
  const g = new T.Group(), item = new T.Group(), o = new T.Mesh(cyl, occMat), s = new T.Mesh(open, shMat.clone());
  o.scale.set(.965, ratio * .965, 3); o.renderOrder = -2; s.scale.set(.972, ratio * .972, 1.4); s.material.uniforms.s.value = sh; s.renderOrder = -1;
  g.add(item, o, s); g.matrixAutoUpdate = false; scene.add(g); return { g, item, o, s };
}
const rigs = { ring: rig(1, .17), brace: rig(WRIST_RATIO, .11) };
const BONES = [[6, 7], [7, 8], [10, 11], [11, 12], [14, 15], [15, 16], [18, 19], [19, 20], [3, 4]], bones = BONES.map(() => { const m = new T.Mesh(cyl, occMat); m.renderOrder = -2; scene.add(m); return m; });
const show = new T.Group(); scene.add(show);
const cache = {}, model = (k, id) => cache[k + id] ??= bakeAO(R, (k === 'ring' ? RINGS : BRACES)[id][3]());
function hide() { rigs.ring.g.visible = rigs.brace.g.visible = false; bones.forEach(b => b.visible = false); }

// 썸네일
const thumbs = {}, queue = [];
function pose(o, k) { o.rotation.set(k === 'ring' ? .6 : .8, k === 'ring' ? -.45 : -.3, 0, 'XYZ'); }
function shoot() { // 한 프레임에 한 장씩. 첫 화면이 늦지 않게 한다
  const q = queue.findIndex(x => x[0] === S.tab), [k, id] = queue.splice(Math.max(0, q), 1)[0], r = k === 'ring' ? 1.55 : 1.3, y = k === 'ring' ? .15 : 0;
  hide(); show.visible = true; R.setPixelRatio(1); R.setSize(256, 256, false); show.clear(); show.userData.id = ''; show.add(model(k, id)); pose(show, k);
  Object.assign(cam, { left: -r, right: r, top: r + y, bottom: -r + y, near: -10, far: 10 }); cam.updateProjectionMatrix(); draw();
  thumbs[k + id] = R.domElement.toDataURL(); const i = $('items').querySelector(`[data-k="${id}"] img`); if (i && S.tab === k) i.src = thumbs[k + id]; cw = 0;
}
for (const [k, L] of [['ring', RINGS], ['brace', BRACES]]) for (const id in L) queue.push([k, id]);

// ---- 상태: idle(제품 보기) / live
let mode = 'idle', src = null, W = 1, H = 1, stream = null, facing = 'environment', tracker = null, running = '', epoch = 0, lms = null;
let cw = 0, ch = 0, spin = { x: .5, y: -.42, drag: null, auto: !matchMedia('(prefers-reduced-motion:reduce)').matches };
const say = t => { if ($('msg').textContent !== t) $('msg').textContent = t; };
let setMode = m => { room.mix.value = 0; mode = m; stage.classList.toggle('on', m !== 'idle'); view.classList.toggle('flip', m === 'live' && facing === 'user');
  $('cam').hidden = m === 'live'; $('swap').hidden = m !== 'live'; $('stop').hidden = m === 'idle'; $('save').hidden = m === 'idle' || !downloads; wrist = digit = arm = null;
  if (m === 'idle') say('드래그하면 돌려볼 수 있어요'); lms = null; seen = 0; dirty = true; };
let downloads = null, seen = 0, dirty = true;
window.claude?.use?.('downloads').then(d => { downloads = d; $('save').hidden = mode === 'idle' || !d; }).catch(() => {});
if (!window.claude) downloads = { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } };

async function load() {
  if (tracker) return tracker;
  const total = 21613031; let got = 0;
  const get = async u => { const r = await fetch(u); if (!r.ok) throw Error(u + ' ' + r.status); const rd = r.body.getReader(), c = [];
    for (;;) { const { done, value } = await rd.read(); if (done) break; c.push(value); got += value.length; say(`손 인식 준비 중 ${Math.min(99, Math.round(got / total * 100))}%`); } return new Blob(c, { type: 'application/wasm' }); };
  const url = u => new URL(u, import.meta.url).href;
  const [{ HandLandmarker }, wasm, task] = await Promise.all([import('./vendor/vision_bundle.js'), get(url('vendor/vision_wasm_internal.wasm')), get(url('vendor/hand_landmarker.bin'))]);
  say('손 인식을 켜는 중'); const buf = new Uint8Array(await task.arrayBuffer()), blob = URL.createObjectURL(wasm); let err;
  for (const bin of [blob, url('vendor/vision_wasm_internal.wasm')]) for (const delegate of ['GPU', 'CPU']) try {
    tracker = await HandLandmarker.createFromOptions({ wasmLoaderPath: url('vendor/vision_wasm_internal.js'), wasmBinaryPath: bin }, { baseOptions: { modelAssetBuffer: buf.slice(), delegate }, numHands: 1, runningMode: 'IMAGE', minHandDetectionConfidence: .4 });
    running = 'IMAGE'; URL.revokeObjectURL(blob); return tracker;
  } catch (e) { err = e; }
  throw err;
}
const halt = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; };
async function live() {
  const me = ++epoch; halt(); let s;
  try { say('카메라를 여는 중'); s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } } }); }
  catch (e) { if (me !== epoch) return; setMode('idle'); say(e.name === 'NotFoundError' ? '카메라를 찾지 못했어요' : '카메라가 막혀 있어요. 권한을 허용하거나 사파리·크롬에서 열어주세요'); return; }
  if (me !== epoch) { s.getTracks().forEach(t => t.stop()); return; }
  stream = s; const f = s.getVideoTracks()[0].getSettings().facingMode; if (!f && !matchMedia('(pointer:coarse)').matches) facing = 'user';
  const v = document.createElement('video'); v.playsInline = v.muted = true; v.srcObject = s; await v.play().catch(() => {});
  if (me !== epoch) return; src = v; setMode('live');
  try { await load(); if (running !== 'VIDEO') { await tracker.setOptions({ runningMode: 'VIDEO' }); running = 'VIDEO'; } }
  catch (e) { console.error(e); if (me === epoch) { stop(); say('손 인식을 불러오지 못했어요. 다시 시도해 주세요'); } }
}
function stop() { epoch++; halt(); src = null; R.toneMappingExposure = 1; setMode('idle'); }

// ---- 손 좌표 풀이
const F = { x: null, d: null, t: 0, hand: 0 };
function smooth(a, unit, now) { // One Euro 필터: 멈추면 떨림을 줄이고, 움직이면 바로 따라간다
  if (!F.x || now - F.t > 350) { F.x = a.slice(); F.d = a.map(() => 0); F.t = now; return a; }
  const dt = Math.max(.001, (now - F.t) / 1000), al = c => 1 / (1 + 1 / (2 * Math.PI * c * dt)); F.t = now;
  a.forEach((v, i) => { const s = (v - F.x[i]) / unit / dt; F.d[i] += al(1) * (s - F.d[i]); F.x[i] += al(1.6 + .035 * Math.abs(F.d[i])) * (v - F.x[i]); });
  return F.x.slice();
}
function solve(r) {
  const L = r.landmarks[0], G = r.worldLandmarks[0], hd = r.handedness[0][0]; let a = 0, b = 0;
  const mean = (A, k) => A.reduce((s, p) => s + p[k], 0) / 21, mx = mean(L, 'x'), my = mean(L, 'y'), gx = mean(G, 'x'), gy = mean(G, 'y');
  L.forEach((p, i) => { a += ((p.x - mx) * W) ** 2 + ((p.y - my) * H) ** 2; b += (G[i].x - gx) ** 2 + (G[i].y - gy) ** 2; });
  const s = Math.sqrt(a / b); let q = L.flatMap((p, i) => [p.x * W, -p.y * H, -G[i].z * s]);
  const sg = (hd.categoryName === 'Left' ? 1 : -1) * hd.score;
  const now = performance.now(); if (now - F.t > 350) F.hand = sg; F.hand += .15 * (sg - F.hand); q = smooth(q, s / 1000, now);
  const P = Array.from({ length: 21 }, (_, i) => new T.Vector3(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]));
  return { P, sg: Math.sign(F.hand) || 1, mm: (P[5].distanceTo(P[17]) / 60 + P[0].distanceTo(P[9]) / 95) / 2 };
}
const v3 = () => new T.Vector3();
function seat(rg, pos, axis, up, r, tilt) {
  const z = axis.clone().normalize(), y = up.clone().addScaledVector(z, -up.dot(z)).normalize(); if (tilt) z.applyAxisAngle(new T.Vector3(0, 0, 1), -tilt * D), y.addScaledVector(z, -y.dot(z)).normalize();
  const x = v3().crossVectors(y, z); rg.g.matrix.makeBasis(x.multiplyScalar(r), y.multiplyScalar(r), z.multiplyScalar(r)).setPosition(pos); rg.g.visible = true;
}
const D = Math.PI / 180;
// 손목·손가락을 가로지르는 띠의 색을 읽어 피부 경계를 찾는다. 결과는 mm 단위 {c: 중심 치우침, w: 너비}
const SN = 120, small = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); let shot = null, wrist = null, arm = null, digit = null, digitOf = '';
const WRIST = { u: 1, lo: 12, hi: 50, w: [36, 74], d: 34 }, DIGIT = { u: .35, lo: 14, hi: 42, w: [38, 66], d: 24 }; // u = 띠 1px의 mm, 나머지는 px
function grab() { const k = Math.min(1, 720 / Math.max(W, H)), w = Math.round(W * k), h = Math.round(H * k), c = small.canvas; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } small.drawImage(src, 0, 0, w, h); shot = { d: small.getImageData(0, 0, w, h).data, w, h, k };
  tiny.imageSmoothingQuality = 'high'; tiny.globalAlpha = room.mix.value ? .35 : 1; tiny.drawImage(c, 0, 0, 24, 24); room.tex.value.needsUpdate = true; room.size.value.set(W, H); room.mix.value = 1;
  const t = tiny.getImageData(0, 0, 24, 24).data, L = [], lin = [0, 0, 0]; for (let i = 0; i < t.length; i += 4) { L.push((t[i] * .3 + t[i + 1] * .59 + t[i + 2] * .11) / 255); for (let j = 0; j < 3; j++) lin[j] += (t[i + j] / 255) ** 2.2 / 576; }
  const g = lin[0] * .3 + lin[1] * .59 + lin[2] * .11; room.avg.value.set(g, g, g); L.sort((a, b) => a - b); // 영상의 가장 어두운·밝은 정도에 금속의 명암을 맞춘다
  level[0] += (Math.min(.09, L[28] * .25) - level[0]) * .2; level[1] += (Math.min(1, Math.max(.8, L[560] * .3 + .72)) - level[1]) * .2; }
const side = ax => { const a = Math.hypot(ax.x, ax.y) || 1; return [-ax.y / a, ax.x / a]; }; // 축에 수직인 화면 방향
const slide = (pos, ax, d) => { const [x, y] = side(ax); pos.x += x * d; pos.y += y * d; };
const strip = new Float32Array(SN * 4);
function measure(pos, ax, mm, o) {
  if (!shot || Math.hypot(ax.x, ax.y) < .5 * ax.length() || pos.x < 0 || pos.x > W || pos.y > 0 || pos.y < -H) return null;
  const [ux, uy] = side(ax), { d, w: sw, h: sh, k } = shot, C = SN / 2, u = mm * o.u; strip.fill(0);
  for (let i = 0; i < SN; i++) for (let j = -1; j <= 1; j++) { const x = (pos.x + ux * (i - C) * u + uy * j * u * 1.5) * k | 0, y = -(pos.y + uy * (i - C) * u - ux * j * u * 1.5) * k | 0; if (x < 0 || y < 0 || x >= sw || y >= sh) continue; const q = (y * sw + x) * 4; for (let c = 0; c < 3; c++) strip[i * 4 + c] += d[q + c] / 3; strip[i * 4 + 3] += 85; }
  // 양쪽에서 색이 가장 급하게 바뀌는 곳의 짝을 고른다. 피부의 완만한 음영에는 속지 않는다
  const avg = (i, c) => (strip[i * 4 + c] + strip[i * 4 + 4 + c] + strip[i * 4 + 8 + c]) / 3 + 4;
  const jump = (i, s) => { const a = s > 0 ? i - 4 : i + 2, b = s > 0 ? i + 1 : i - 3; if (strip[b * 4 + 7] < 200) return 0; const A = [0, 1, 2].map(c => avg(a, c)), B = [0, 1, 2].map(c => avg(b, c)), x = A[0] + A[1] + A[2], y = B[0] + B[1] + B[2];
    return Math.min(1, Math.abs(Math.log(x / y))) * .8 + 2 * (Math.abs(A[0] / x - B[0] / y) + Math.abs(A[2] / x - B[2] / y)); };
  const R = [], N = []; for (let i = o.lo; i < o.hi; i++) { R[i] = jump(C + i, 1); N[i] = jump(C - i, -1); }
  let best = .13, out = null; for (let p = o.lo; p < o.hi; p++) for (let n = o.lo; n < o.hi; n++) { const w = p + n; if (w < o.w[0] || w > o.w[1] || Math.abs(p - n) > o.d) continue; const q = Math.min(R[p], N[n]) + .15 * Math.max(R[p], N[n]); if (q > best) { best = q; out = { c: (p - n) / 2 * o.u, w: w * o.u }; } }
  return out;
}
const ease = (a, q, k) => a ? { c: a.c + (q.c - a.c) * k, w: a.w + (q.w - a.w) * k } : q;
// 손목에서 팔꿈치 쪽으로 걸어 내려가며 팔의 중심을 짚어, 손과 따로 움직이는 팔뚝의 방향을 구한다 (손 방향에서 벗어난 각도)
function forearm(from, hand, mm) {
  const base = Math.atan2(-hand.y, -hand.x), flat = Math.hypot(hand.x, hand.y); let a = base + (arm ?? 0), x = from.x, y = from.y; const got = [];
  for (const step of [12, 13, 13, 13]) { x += Math.cos(a) * step * mm * flat; y += Math.sin(a) * step * mm * flat;
    const ax = new T.Vector3(-Math.cos(a), -Math.sin(a), 0), p = new T.Vector3(x, y, 0), m = measure(p, ax, mm, WRIST); if (!m || (got.length && Math.abs(m.w - got.at(-1).w) > 13)) break; // 소매를 만나면 멈춘다
    slide(p, ax, m.c * mm); x = p.x; y = p.y; got.push({ x, y, w: m.w }); if (got.length > 1) { const f = got[0]; a = Math.atan2(y - f.y, x - f.x); } }
  if (got.length < 3) return null; const f = got[0], l = got.at(-1), t = Math.atan2(l.y - f.y, l.x - f.x) - base, turn = Math.atan2(Math.sin(t), Math.cos(t));
  return Math.abs(turn) < 1.1 ? turn : null;
}
let dirs = {};
function place() {
  hide(); if (!lms) { arm = null; return; } if (tick % 3 === 0) grab(); const { P, sg, mm } = lms, lat = P[17].clone().sub(P[5]); lat.z *= .8;
  // 새끼 쪽 관절이 손바닥 쪽으로 처져 있어, 손등 방향을 검지 쪽으로 되돌려야 보석이 가운데 온다
  const back = ax => v3().crossVectors(ax, lat).multiplyScalar(sg).normalize().addScaledVector(lat.clone().normalize(), -.42).normalize();
  if (S.ring !== 'none') { const [, a, b, rad] = FINGERS[S.finger], ax = P[b].clone().sub(P[a]), f = S.fit.ring, up = back(ax), n = ax.length() || 1; dirs.ring = [ax.x / n, ax.y / n, n / 100];
    if (S.finger === 'thumb') up.addScaledVector(lat.clone().normalize(), -1.1);
    const pos = P[a].clone().addScaledVector(ax, (S.finger === 'thumb' ? .45 : .58) + f.pos / 100); let r = rad;
    if (digitOf !== S.finger) { digit = null; digitOf = S.finger; }
    if (tick % 3 === 0) { const q = measure(pos, ax, mm, DIGIT); if (q && Math.abs(q.w / 2 - rad) < rad * .3) digit = ease(digit, q, .2); else if (digit) digit.c *= .97; }
    if (digit) { slide(pos, ax, digit.c * mm); r = digit.w / 2 * 1.03; }
    seat(rigs.ring, pos, ax, up, r * mm * f.size / 100, f.tilt); }
  if (S.brace !== 'none') { const f = S.fit.brace, m = P[5].clone().add(P[9]).add(P[13]).add(P[17]).multiplyScalar(.25), hand = m.sub(P[0]).normalize(), look = tick % 3 === 0;
    if (look) { const t = forearm(P[0], hand, mm); arm = t === null ? (arm ?? 0) * .96 : (arm ?? t) + (t - (arm ?? t)) * .3; }
    // 화면 안에서는 팔뚝을, 앞뒤 기울기는 손을 (손목이 꺾인 만큼 줄여서) 따른다
    const z = new T.Vector3(0, 0, 1), ax = hand.clone(); ax.z *= .8; ax.normalize(); const up = back(ax).applyAxisAngle(z, arm ?? 0); ax.applyAxisAngle(z, arm ?? 0); up.addScaledVector(ax, -up.dot(ax)).normalize();
    const pos = P[0].clone().addScaledVector(ax, (-19 + f.pos * .8) * mm), x = v3().crossVectors(up, ax), [sx, sy] = side(ax), seen = Math.hypot(x.x * sx + x.y * sy, WRIST_RATIO * (up.x * sx + up.y * sy)); let r = 30; // seen = 돌아간 손목이 화면에서 보이는 폭의 비율
    if (look) { const q = measure(pos, ax, mm, WRIST); if (q && q.w / seen > 44 && q.w / seen < 76) wrist = ease(wrist, { c: q.c, w: q.w / seen }, .25); else if (wrist) wrist = { ...wrist, c: wrist.c * .97 }; }
    if (wrist) { slide(pos, ax, wrist.c * mm); r = wrist.w / 2 * 1.02; }
    // 여유가 있는 팔찌는 중력 방향으로 살짝 처진다
    const it = rigs.brace.item, slack = /alhambra|hardwear|ancre/.test(S.brace) ? .07 : .05; it.scale.setScalar(1 + slack * .8); it.position.set(-x.y * slack * .8, -up.y * slack * .8, 0);
    dirs.brace = [ax.x, ax.y, .8 * mm]; seat(rigs.brace, pos, ax, up, r * mm * f.size / 100, f.tilt); }
  BONES.forEach(([a, b], i) => { const o = bones[i], d = P[b].clone().sub(P[a]), n = d.length(); o.position.copy(P[a]).addScaledVector(d, .5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), d.divideScalar(n || 1)); o.scale.set(6.3 * mm, 6.3 * mm, n); o.visible = true; });
}
const pr = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); pr.canvas.width = pr.canvas.height = 16;
const tone = [1, 1, 1], castC = new T.Color();
function light() { if (lms) { const p = lms.P[9].clone().add(lms.P[0]).multiplyScalar(.5), q = 22 * lms.mm; pr.drawImage(src, p.x - q, -p.y - q, 2 * q, 2 * q, 0, 0, 16, 16); } else pr.drawImage(src, 0, 0, 16, 16); // 피부 밝기에 노출을 맞춘다
   const d = pr.getImageData(0, 0, 16, 16).data; const c = [0, 0, 0]; for (let i = 0; i < d.length; i++) if (i % 4 < 3) c[i % 4] += d[i] / 65280; const s = (c[0] + c[1] + c[2]) * 65280, m = s / 3 / 65280 + .01, f = .3;
  tone.forEach((t, i) => tone[i] += (T.MathUtils.clamp(1 + (c[i] / m - 1) * .3, .85, 1.15) - t) * f); castC.setRGB(...tone); setCast(castC);
  const e = T.MathUtils.clamp(.34 + s / 768 / 255 * .95, .45, 1.1); R.toneMappingExposure += (e - R.toneMappingExposure) * .3; }

// ---- 그리기
let px = 1, lastV = -1, tick = 0, lost = 0;
// 영상보다 지나치게 선명하면 합성 티가 나므로 카메라 화질에 맞춘다
function fitView() { const r = stage.getBoundingClientRect(), full = Math.min(2, Math.max(devicePixelRatio, mode === 'live' ? 1 : 2)), dpr = mode === 'live' && W > 1 ? Math.max(1, Math.min(full, 1.6 / Math.max(r.width / W, r.height / H))) : full; if (r.width !== cw || r.height !== ch || R.getPixelRatio() !== dpr) { cw = r.width; ch = r.height; R.setPixelRatio(dpr); R.setSize(cw, ch, false); bg.width = cw * dpr; bg.height = ch * dpr; dirty = true; } }
function frame() {
  requestAnimationFrame(frame); if (mode === 'idle' && queue.length) shoot(); fitView(); if (!cw || !ch) return;
  if (mode === 'idle') {
    if (spin.auto && !spin.drag) spin.y += .006; const k = S[S.tab] !== 'none' ? S.tab : S.tab === 'ring' ? 'brace' : 'ring', id = S[k];
    show.visible = true; hide(); if (show.userData.id !== k + id) { show.clear(); if (id !== 'none') show.add(model(k, id)); show.userData.id = k + id; }
    show.rotation.set(spin.x, spin.y, 0, 'XYZ'); const r = k === 'ring' ? 2 : 1.55, a = cw / ch, free = Math.max(120, ch - 176), h = Math.max(r * .86 * ch / free, r * .9 / a), y = (k === 'ring' ? .1 : 0) + 14 * 2 * h / ch;
    Object.assign(cam, { left: -h * a, right: h * a, top: h + y, bottom: -h + y, near: -20, far: 20 }); cam.updateProjectionMatrix(); ctx.clearRect(0, 0, bg.width, bg.height); draw(); return;
  }
  if (show.visible) { show.visible = false; show.clear(); show.userData.id = ''; }
  if (mode === 'live') {
    if (src.readyState < 2 || (src.currentTime === lastV && !dirty)) return; lastV = src.currentTime; W = src.videoWidth; H = src.videoHeight;
    if (tracker && running === 'VIDEO') { const r = tracker.detectForVideo(src, performance.now());
      if (r.landmarks[0]) { lms = solve(r); lost = 0; if (!seen++) dirty = true; say(seen < 90 ? '손등을 카메라 쪽으로 펴 주세요' : '착용 중'); } else if (++lost > 6) { lms = null; seen = 0; say('손 전체를 화면에 보여주세요'); } }
    if (tick++ % 10 === 0) light();
  }
  dirty = false; place();
  const k = Math.max(cw / W, ch / H), hw = cw / k / 2, hh = ch / k / 2, z = Math.max(W, H) * 3, q = bg.width / cw * k;
  Object.assign(cam, { left: W / 2 - hw, right: W / 2 + hw, top: -H / 2 + hh, bottom: -H / 2 - hh, near: -z, far: z }); cam.updateProjectionMatrix();
  ctx.clearRect(0, 0, bg.width, bg.height); ctx.drawImage(src, bg.width / 2 - W * q / 2, bg.height / 2 - H * q / 2, W * q, H * q);
  draw(); px = k;
}

// ---- 화면 조작
const press = (b, on) => b.setAttribute('aria-pressed', on);
function chips(sec, L, key, sw, then) { const row = $(sec).querySelector('.row'); row.replaceChildren(...Object.keys(L).map(k => { const b = document.createElement('button'); b.dataset.k = k; if (sw) { const i = document.createElement('i'); i.style.background = L[k][1]; b.append(i); } b.append(L[k][0]); b.onclick = () => { S[key] = k; then?.(); ui(); }; return b; })); }
function items() { const L = S.tab === 'ring' ? RINGS : BRACES, has = Object.fromEntries(Object.entries(BRANDS).filter(([b]) => b === 'all' || Object.values(L).some(x => x[0] === b)));
  if (!has[S.brand]) S.brand = 'all';
  chips('brands', has, 'brand', 0, items);
  $('items').replaceChildren(...[...Object.keys(L).filter(k => S.brand === 'all' || L[k][0] === S.brand), 'none'].map(k => { const b = document.createElement('button'); b.dataset.k = k;
    if (L[k]) { const i = new Image(), s = document.createElement('small'); if (thumbs[S.tab + k]) i.src = thumbs[S.tab + k]; i.alt = ''; s.textContent = BRANDS[L[k][0]][0]; b.append(i, s); } b.append(L[k]?.[1] ?? '착용 안 함'); b.onclick = () => { S[S.tab] = k; ui(); }; return b; })); }
function ui() {
  setMetal(S.metal); setStone(S.stone); setInlay(S.inlay);
  for (const k of ['ring', 'brace']) { const g = rigs[k].item; rigs[k].s.material.uniforms.s.value = k === 'ring' ? (/bzero|quatre/.test(S.ring) ? .28 : /setting|twire|clou|josephine/.test(S.ring) ? .14 : .21) : /alhambra|twire/.test(S.brace) ? .045 : .11; if (g.userData.id !== S[k]) { g.clear(); g.userData.id = S[k]; } if (S[k] !== 'none' && mode !== 'idle') g.add(model(k, S[k])); press($('t-' + k), S.tab === k); }
  for (const b of $('items').children) press(b, b.dataset.k === S[S.tab]);
  for (const [s, k] of [['fingers', 'finger'], ['metals', 'metal'], ['stones', 'stone'], ['inlays', 'inlay'], ['brands', 'brand']]) for (const b of $(s).querySelectorAll('button')) press(b, b.dataset.k === S[k]);
  const L = S.tab === 'ring' ? RINGS : BRACES; $('fingers').hidden = S.tab !== 'ring'; $('stones').hidden = L[S[S.tab]]?.[2] !== 'gem'; $('inlays').hidden = L[S[S.tab]]?.[2] !== 'inlay';
  for (const f of ['size', 'pos', 'tilt']) { const e = $('f-' + f), v = S.fit[S.tab][f]; e.value = Math.round(v); e.nextElementSibling.textContent = Math.round(v) + (f === 'size' ? '%' : f === 'tilt' ? '°' : ''); }
  for (const b of $('sect').children) { const x = b.dataset.s; b.hidden = x === 'fingers' ? $('fingers').hidden : x === 'stones' ? $('stones').hidden && $('inlays').hidden : false; if (b.hidden && $('panel').dataset.s === x) sect('goods'); }
  dirty = true; try { localStorage.setItem('jewelryAR', JSON.stringify(S)); } catch {}
}
const sm = setMode; setMode = m => { sm(m); if (m === 'idle') for (const k of ['ring', 'brace']) { rigs[k].item.clear(); rigs[k].item.userData.id = ''; } ui(); };
for (const k of ['ring', 'brace']) $('t-' + k).onclick = () => { S.tab = k; items(); ui(); };
for (const f of ['size', 'pos', 'tilt']) $('f-' + f).oninput = e => { S.fit[S.tab][f] = +e.target.value; ui(); };
$('reset').onclick = () => { S.fit[S.tab] = FIT(); ui(); };
$('cam').onclick = live; $('stop').onclick = stop; $('swap').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; live(); };
$('save').onclick = async () => { const c = document.createElement('canvas'); c.width = bg.width; c.height = bg.height; const x = c.getContext('2d'); x.fillStyle = '#2a0512'; x.fillRect(0, 0, c.width, c.height);
  if (view.classList.contains('flip')) { x.translate(c.width, 0); x.scale(-1, 1); } x.drawImage(bg, 0, 0); x.drawImage(R.domElement, 0, 0, c.width, c.height);
  try { await downloads.save({ filename: 'jewelry-fitting.jpg', data: await new Promise(r => c.toBlob(r, 'image/jpeg', .92)) }); } catch { say('저장하지 않았어요'); } };
const pts = new Map(); let pinch = 0;
const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }, lim = (v, e) => Math.max(+e.min, Math.min(+e.max, v));
stage.addEventListener('pointerdown', e => { if (e.target.closest('#bar')) return; stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) pinch = gap(); spin.drag = true; });
stage.addEventListener('pointermove', e => { const o = pts.get(e.pointerId); if (!o) return; let dx = e.clientX - o[0], dy = e.clientY - o[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (mode === 'idle') { if (pts.size === 1) { spin.y += dx * .01; spin.x = Math.max(-1.4, Math.min(1.4, spin.x + dy * .01)); } return; }
  const f = S.fit[S.tab]; if (S[S.tab] === 'none') return;
  if (pts.size === 2) { const g = gap(); f.size = lim(f.size * g / (pinch || g), $('f-size')); pinch = g; }
  else if (pts.size === 1 && lms && dirs[S.tab]) { if (view.classList.contains('flip')) dx = -dx; const [x, y, u] = dirs[S.tab]; f.pos = lim(f.pos + (dx * x - dy * y) / px / u, $('f-pos')); }
  else return; ui(); });
for (const t of ['pointerup', 'pointercancel']) stage.addEventListener(t, e => { pts.delete(e.pointerId); spin.drag = pts.size > 0; });
stage.addEventListener('wheel', e => { if (mode === 'idle' || S[S.tab] === 'none') return; e.preventDefault(); const f = S.fit[S.tab]; f.size = lim(f.size - Math.sign(e.deltaY) * 2, $('f-size')); ui(); }, { passive: false });
const sect = k => { $('panel').dataset.s = k; for (const b of $('sect').children) press(b, b.dataset.s === k); };
for (const b of $('sect').children) b.onclick = () => sect(b.dataset.s);
addEventListener('pagehide', halt);
setMetal(S.metal); setStone(S.stone); setInlay(S.inlay);
chips('fingers', FINGERS, 'finger'); chips('metals', METALS, 'metal', 1); chips('stones', STONES, 'stone', 1); chips('inlays', INLAYS, 'inlay', 1); items(); ui(); sect('goods'); frame();
