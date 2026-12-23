// 주얼리 3D 모델. 좌표계: Z = 손가락/팔 방향, +Y = 손등 쪽, 안쪽 반지름 = 1
import * as T from './vendor/three.module.min.js';

// 촬영 스튜디오 조명. 금속 반사와 보석 굴절이 같은 조명을 본다. -Z(제품 뒤)는 피부
const STUDIO = `
  float card(vec3 d,vec3 c,vec3 u,vec2 h,float e){c=normalize(c);u=normalize(u-c*dot(u,c));vec3 v=cross(c,u);float z=dot(d,c);if(z<=.02)return 0.;
    vec2 q=abs(vec2(dot(d,v),dot(d,u))/z)-h;return (1.-smoothstep(-e,e,q.x))*(1.-smoothstep(-e,e,q.y));}
  vec3 studio(vec3 d){
    float a=atan(d.x,d.z),g=mix(.05,.34,smoothstep(-.6,.8,d.y));g*=1.-.5*smoothstep(.5,.97,d.z);
    g*=.72+.28*sin(a*3.+1.)*sin(a*7.+d.y*4.)+.25*sin(d.y*9.+a*2.); // 가구·벽의 얼룩덜룩한 명암
    vec3 c=vec3(max(g,.02))*mix(vec3(1.,.93,.86),vec3(.93,.97,1.),smoothstep(-.2,.6,d.x));
    c=mix(c,vec3(.34,.25,.2),smoothstep(.05,-.55,d.z)*(1.-.6*smoothstep(.2,.9,d.y)));
    vec3 w=vec3(-.55,.8,.55); // 격자창
    float win=card(d,w,vec3(0,0,-1),vec2(.62,.5),.02)*(1.-card(d,w,vec3(0,0,-1),vec2(.025,.6),.012))*(1.-card(d,w+vec3(.0,.02,.0),vec3(0,0,-1),vec2(.7,.022),.012));
    c+=vec3(6.6,6.9,7.4)*win;
    c+=vec3(5.6,5.1,4.4)*card(d,vec3(1.,.35,.5),vec3(0,1,0),vec2(.12,.9),.025);
    c+=vec3(2.2,2.,1.7)*card(d,vec3(-1.,-.1,.45),vec3(0,1,0),vec2(.16,.7),.07);
    c+=vec3(4.4,4.2,3.9)*card(d,vec3(.3,.5,1.),vec3(1,0,0),vec2(.06,.28),.02);
    c+=vec3(9.,8.4,7.2)*smoothstep(.9965,.9985,dot(d,normalize(vec3(.55,1.,.25))));
    c+=vec3(9.,8.4,7.2)*smoothstep(.9965,.9985,dot(d,normalize(vec3(-.05,1.,.75))));
    c+=vec3(.9,.8,.7)*card(d,vec3(.1,-1.,.6),vec3(1,0,0),vec2(.14,.9),.08);
    c*=1.-.8*card(d,vec3(.66,.5,.7),vec3(0,1,0),vec2(.08,.7),.04);
    c*=1.-.75*card(d,vec3(-.7,-.35,.85),vec3(0,1,0),vec2(.12,.5),.06);
    return c;}`;

// 필름처럼 밝은 곳은 색이 빠지며 희어지는 톤 곡선
T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  'vec3 CustomToneMapping( vec3 color ) { vec3 y=1.-exp(-1.4*toneMappingExposure*color);y=mix(y,y*y*(3.-2.*y),.5);float l=dot(y,vec3(.3,.59,.11));return mix(vec3(l),y,mix(.98,.74,smoothstep(.45,1.,l))); }');
// 금속에 비칠 카메라 영상(작게 줄여 흐린 것). mix 0이면 스튜디오 조명만 쓴다
export const room = { tex: { value: null }, size: { value: new T.Vector2(1, 1) }, mix: { value: 0 }, avg: { value: new T.Vector3(.5, .5, .5) } };

export const METALS = { yellow: ['옐로 골드', '#fad18a'], rose: ['로즈 골드', '#f0b8a0'], white: ['화이트 골드', '#e9e7e3'] };
// absorb: 보석 안을 지나는 빛이 흡수되는 정도(R,G,B)
export const STONES = {
  diamond: ['다이아몬드', '#f4f8ff', [.02, .01, 0]], sapphire: ['사파이어', '#2f55d8', [1.9, 1.15, .1]],
  emerald: ['에메랄드', '#1c9c62', [1.9, .15, 1.05]], ruby: ['루비', '#d81e46', [.1, 2.1, 1.4]] };

export const metalMat = new T.MeshStandardMaterial({ metalness: 1, roughness: .09, vertexColors: true });
const darkMat = metalMat.clone(); // 홈·각인용
const mk = c => new T.MeshStandardMaterial({ metalness: 1, roughness: .1, vertexColors: true, color: c });
const fixed = { yellow: mk(METALS.yellow[1]), rose: mk(METALS.rose[1]), white: mk(METALS.white[1]), brown: mk('#6b4433'), steel: mk('#c9cdd3') }; // 금속 선택과 무관한 색
export const INLAYS = { pearl: ['자개', '#fcf8f1'], onyx: ['오닉스', '#121214'], malachite: ['말라카이트', '#0f7a55'], carnelian: ['카닐리언', '#b3361c'] };
const inlayMat = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: .3, clearcoat: 1, clearcoatRoughness: .08 });
export const setInlay = k => { inlayMat.color.set(INLAYS[k][1]); inlayMat.iridescence = k === 'pearl' ? .7 : 0; };
const cast = { value: new T.Color(1, 1, 1) };
const absorb = { value: new T.Vector3() }, clear = { value: new T.Vector3(...STONES.diamond[2]) };
export const setMetal = k => { metalMat.color.set(METALS[k][1]); darkMat.color.set(METALS[k][1]).multiplyScalar(.3); };

export const setStone = k => absorb.value.set(...STONES[k][2]);

// 촬영 장소의 빛 색을 금속·보석에 옅게 입힌다
for (const m of [metalMat, darkMat, inlayMat, ...Object.values(fixed)]) m.onBeforeCompile = h => { Object.assign(h.uniforms, { uCast: cast, uCam: room.tex, uSize: room.size, uMix: room.mix, uAvg: room.avg });
  h.vertexShader = 'varying vec3 vO;varying vec2 vW;\n' + h.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;vW=(modelMatrix*vec4(position,1.)).xy;');
  h.fragmentShader = `uniform vec3 uCast,uAvg;uniform sampler2D uCam;uniform vec2 uSize;uniform float uMix;varying vec3 vO;varying vec2 vW;
    float hs(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
  ` + h.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      float smud=ns(vO*5.),scr=ns(vec3(vO.x*22.,vO.y*22.,vO.z*150.));roughnessFactor+=.10*smud*smud+.07*smoothstep(.62,.9,scr);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal=normalize(normal+.03*(vec3(ns(vO*7.),ns(vO*7.+9.),ns(vO*7.+21.))-.5)+.018*(vec3(ns(vO*38.),ns(vO*38.+5.),ns(vO*38.+13.))-.5));`)
    .replace('#include <opaque_fragment>', `outgoingLight*=uCast;
      if(uMix>0.){vec3 rf=reflect(vec3(0.,0.,-1.),normal);vec2 q=vec2(vW.x/uSize.x,1.+vW.y/uSize.y)+rf.xy*vec2(uSize.y/uSize.x,1.)*(.10+.22*(1.-abs(rf.z)));
        vec3 cam=texture2D(uCam,clamp(q,.02,.98)).rgb;
        outgoingLight=outgoingLight*mix(vec3(1.),clamp(cam/(uAvg+.04),.35,1.7),uMix*.6)+diffuseColor.rgb*cam*uMix*.16;}
      #include <opaque_fragment>`); };
export const setCast = c => cast.value.copy(c);

// ---- 보석: 면(plane) 목록 하나로 형상과 내부 굴절을 모두 계산한다
const pl = (tilt, az, r, y) => { // 수평에서 tilt만큼 기운 면. 반지름 r, 높이 y를 지난다
  const n = new T.Vector3(Math.sin(tilt) * Math.sin(az), Math.cos(tilt), Math.sin(tilt) * Math.cos(az));
  return new T.Vector4(n.x, n.y, n.z, r * Math.sin(tilt) + y * Math.cos(tilt));
};
const D = Math.PI / 180;
function brilliant(full) {
  const p = [new T.Vector4(0, 1, 0, .34)], ring = (n, o, t, r, y) => { for (let i = 0; i < n; i++) p.push(pl(t * D, (i + o) * 2 * Math.PI / n, r, y)); };
  ring(8, 0, 34, 1, .04); ring(8, 0, 139, 1, -.04);
  if (full) { ring(8, .5, 23, .74, .25); ring(16, .5, 41, 1, .035); ring(16, .5, 137, 1, -.03); ring(16, .5, 90, .985, 0); }
  else { ring(8, .5, 40, .98, .04); ring(8, .5, 90, .97, 0); }
  return p;
}
function hull(planes) {
  const pos = [], nor = [], n = planes.map(p => new T.Vector3(p.x, p.y, p.z)), V = n.map(() => []), c = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3();
  for (let i = 0; i < n.length; i++) for (let j = i + 1; j < n.length; j++) { a.crossVectors(n[i], n[j]);
    for (let k = j + 1; k < n.length; k++) {
      const det = a.dot(n[k]); if (Math.abs(det) < 1e-5) continue;
      c.copy(a).multiplyScalar(planes[k].w).addScaledVector(b.crossVectors(n[j], n[k]), planes[i].w).addScaledVector(b.crossVectors(n[k], n[i]), planes[j].w).divideScalar(det);
      if (planes.every((p, q) => n[q].dot(c) <= p.w + 1e-5)) for (const q of [i, j, k]) if (!V[q].some(v => v.distanceToSquared(c) < 1e-8)) V[q].push(c.clone());
    } }
  V.forEach((v, i) => { if (v.length < 3) return;
    const m = v.reduce((s, x) => s.add(x), new T.Vector3()).divideScalar(v.length), u = v[0].clone().sub(m).normalize(), w = n[i].clone().cross(u);
    v.sort((x, y) => { const f = q => Math.atan2(a.copy(q).sub(m).dot(w), a.dot(u)); return f(x) - f(y); });
    for (let k = 1; k < v.length - 1; k++) for (const q of [v[0], v[k], v[k + 1]]) { pos.push(q.x, q.y, q.z); nor.push(n[i].x, n[i].y, n[i].z); } });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  return g;
}
const gemMat = (planes, col) => new T.ShaderMaterial({ uniforms: { P: { value: planes }, A: col, K: cast }, defines: { N: planes.length },
  vertexShader: `varying vec3 vP,vN;varying mat3 vR;void main(){mat4 m=modelMatrix*instanceMatrix;
    vR=mat3(normalize(m[0].xyz),normalize(m[1].xyz),normalize(m[2].xyz));vP=position;vN=normal;gl_Position=projectionMatrix*viewMatrix*m*vec4(position,1.);}`,
  fragmentShader: `uniform vec4 P[N];uniform vec3 A,K;varying vec3 vP,vN;varying mat3 vR;
    ${STUDIO}
    vec3 st(vec3 d){vec3 c=studio(d);return c*c*.42+c*.35;}
    void main(){vec3 n=normalize(vN),v=vec3(0,0,-1)*vR,d=refract(v,n,1./2.4),p=vP,c=vec3(0);float w=1.,L=0.;
      float f=.17+.83*pow(1.-max(dot(-v,n),0.),5.);vec3 spec=f*studio(vR*reflect(v,n));
      for(int b=0;b<6;b++){float t=1e9;vec3 q=vec3(0,1,0);
        for(int i=0;i<N;i++){float e=dot(P[i].xyz,d);if(e>1e-4){float s=(P[i].w-dot(P[i].xyz,p))/e;if(s<t){t=s;q=P[i].xyz;}}}
        t=max(t,0.);p+=d*t;L+=t;vec3 o=refract(d,-q,2.4);
        if(dot(o,o)>0.){float g=.17+.83*pow(1.-max(dot(o,q),0.),5.);
          c+=w*(1.-g)*vec3(st(vR*normalize(o-q*.075)).r,st(vR*o).g,st(vR*normalize(o+q*.075)).b)*exp(-A*L);w*=g;}
        d=reflect(d,-q);}
      c+=w*.25*exp(-A*L);
      gl_FragColor=vec4((c*(1.-f)+spec)*K,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
const cuts = {}, cut = k => cuts[k] ??= (p => ({ p, g: hull(p) }))(brilliant(k === 'full'));
// list: [위치, 바깥 방향, 크기, (선택)기준축]
function gems(kind, list, col = absorb) {
  const { p, g } = cut(kind), m = new T.InstancedMesh(g, gemMat(p, col), list.length), M = new T.Matrix4();
  list.forEach(([pos, up, s], i) => { const z = new T.Vector3(0, 0, 1), y = up.clone().normalize(), x = y.clone().cross(z).normalize(); z.crossVectors(x, y);
    m.setMatrixAt(i, M.makeBasis(x.multiplyScalar(s), y.multiplyScalar(s), z.multiplyScalar(s)).setPosition(pos)); });
  m.frustumCulled = false; return m;
}
// ---- 금속
const V = (x, y, z = 0) => new T.Vector3(x, y, z);
const at = (t, b = 1) => { const n = V(Math.sin(t) * b, Math.cos(t)).normalize(); return { p: V(Math.sin(t), b * Math.cos(t)), n }; };
function sweep(sec, { b = 1, from = 0, to = 2 * Math.PI, exp = 2.6, mat = metalMat, seg = 180, K = 28, bump } = {}) {
  const pos = [], idx = [], open = Math.abs(to - from - 2 * Math.PI) > .01, S = open ? seg + 1 : seg;
  for (let i = 0; i < S; i++) { const t = from + (to - from) * i / seg, { p, n } = at(t, b), { w, h, r = 0, z = 0 } = sec(t);
    for (let k = 0; k < K; k++) { const a = k / K * 2 * Math.PI, f = x => Math.sign(x) * Math.abs(x) ** (2 / exp); let u = f(Math.sin(a)), q = w / 2 * f(Math.cos(a));
      if (bump) { const top = K * .8, c = k < top ? 1 - 2 * k / top : -1 + 2 * (k - top) / (K - top); q = w / 2 * c; u = (k < top ? 1 : -1) * (1 - Math.abs(c) ** exp) ** (1 / exp); } // 무늬가 있는 윗면은 촘촘하고 고르게
      const o = r + h / 2 * (1 + u) + (bump && u > .5 ? bump(t, q) : 0);
      pos.push(p.x + n.x * o, p.y + n.y * o, z + q); } }
  for (let i = 0; i < seg; i++) for (let k = 0; k < K; k++) { const j = (i + 1) % S, l = (k + 1) % K, A = i * K + k, B = j * K + k, C = j * K + l, E = i * K + l; idx.push(A, B, E, B, C, E); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return new T.Mesh(g, mat);
}
const tube = (pts, r, mat = metalMat, closed = false, n = 12) => new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, closed), n, r, 10, closed), mat);
const ball = (p, r, mat = metalMat) => { const m = new T.Mesh(new T.SphereGeometry(r, 20, 14), mat); m.position.copy(p); return m; };
const G = (...a) => { const g = new T.Group(); a.forEach(x => g.add(x)); return g; };
// 타원 둘레를 같은 간격으로 나눈 각도
function even(n, b, r = 0) { const c = [0], M = 720; let q = null;
  for (let i = 0; i <= M; i++) { const { p, n: o } = at(i / M * 2 * Math.PI, b); p.addScaledVector(o, r); if (q) c.push(c.at(-1) + p.distanceTo(q)); q = p; }
  return { len: c.at(-1), t: Array.from({ length: n }, (_, k) => { const s = k / n * c.at(-1); let i = c.findIndex(x => x > s); return (i - 1 + (s - c[i - 1]) / (c[i] - c[i - 1])) / M * 2 * Math.PI; }) }; }
const line = (ts, b, r, s) => ts.map(t => { const { p, n } = at(t, b); return [p.addScaledVector(n, r), n, s]; });
const B = .74; // 손목 단면의 두께/너비 비율

// 부품을 둘레의 각도 t, 높이 r, 폭 방향 z에 세운다 (부품의 +Y가 바깥쪽)
const basis = (t, b, r, z = 0, rot = 0) => { const { p, n } = at(t, b), x = V(n.y, -n.x); p.addScaledVector(n, r).setZ(z); return new T.Matrix4().makeBasis(x, n, V(0, 0, 1)).setPosition(p).multiply(new T.Matrix4().makeRotationY(rot)); };
const put = (geo, spots, mat = metalMat) => { const m = new T.InstancedMesh(geo, mat, spots.length); spots.forEach((q, i) => m.setMatrixAt(i, q)); m.frustumCulled = false; return m; };
const dot = (s, k = 1) => new T.SphereGeometry(s, 16, 10).scale(1, k, 1);
const half = ts => ts.map((x, i) => (x + (ts[i + 1] ?? 2 * Math.PI)) / 2);
const PI = Math.PI;
// 모서리를 굴린 납작한 원판(n=6이면 육각)
function lathe(r, h, c, n) { const P = [[0, h / 2 + r * .03]]; for (let i = 0; i <= 5; i++) { const a = i / 5 * PI / 2; P.push([r - c + c * Math.sin(a), h / 2 - c + c * Math.cos(a)]); } P.push([r, -h / 2]);
  const g = new T.LatheGeometry(P.map(p => new T.Vector2(...p)).reverse(), n); if (n > 8) return g; const f = g.toNonIndexed(); f.computeVertexNormals(); return f; }

function love(b, w, h, n, r) { const { t } = even(n, b, h), s = t.map(x => x + PI / n), rot = i => .5 + i * 1.1;
  return G(sweep(() => ({ w, h }), { b, exp: 7 }), put(new T.TorusGeometry(r, r * .13, 8, 40).rotateX(PI / 2), s.map(x => basis(x, b, h)), darkMat), put(lathe(r * .96, r * .16, r * .07, 40), s.map(x => basis(x, b, h + r * .02))),
    put(new T.BoxGeometry(r * 1.75, r * .06, r * .24), s.map((x, i) => basis(x, b, h + r * .115, 0, rot(i))), darkMat)); }
function clash(b, w, h, n) { const { t } = even(n, b, h), k = even(n, b, h).len / n, z = w * .36;
  return G(sweep(() => ({ w: w * .8, h }), { b, exp: 5 }), put(new T.ConeGeometry(k * .62, k * .55, 4).rotateY(PI / 4), t.map(x => basis(x, b, h + k * .2))),
    put(dot(k * .4), half(t).flatMap(x => [basis(x, b, h * .75, z), basis(x, b, h * .75, -z)])), sweep(() => ({ w: h * .5, h: h * .7, z: w * .5 }), { b, exp: 2 }), sweep(() => ({ w: h * .5, h: h * .7, z: -w * .5 }), { b, exp: 2 })); }
function nail(b, d, over) { const a = -over, e = 2 * PI + over, zf = t => ((t - a) / (e - a) - .5) * d * 1.7, end = (g, t, mat) => { const m = new T.Mesh(g, mat ?? metalMat); m.applyMatrix4(basis(t, b, d / 2, zf(t))); return m; };
  const cone = new T.ConeGeometry(d * .5, d * 2.1, 4).rotateY(PI / 4).rotateZ(PI / 2).translate(-d, 0, 0), head = new T.CylinderGeometry(d * .95, d * .85, d * .32, 32).rotateZ(-PI / 2), g = G(sweep(t => ({ w: d, h: d, z: zf(t) }), { b, from: a, to: e, exp: 2 }), end(cone, a), end(head, e));
  for (let i = 1; i < 5; i++) g.add(end(new T.TorusGeometry(d * .5, d * .045, 8, 28).rotateY(PI / 2), e - i * d * .3)); return g; }
function wire(b, d, bar, e) { const g = G(sweep(() => ({ w: d, h: d }), { b, from: e, to: 2 * PI - e, exp: 2.4 })); // 양 끝이 T자로 끝나는 열린 밴드
  for (const s of [1, -1]) { const m = new T.Mesh(new T.CapsuleGeometry(d * .5, bar, 6, 16).rotateX(PI / 2)); m.material = metalMat; m.applyMatrix4(basis(s * e, b, d / 2)); g.add(m); } return g; }
function quilt(b, w, h, n) { const c = w / 1.55, gr = x => { const q = x - Math.round(x); return Math.exp(-((q / .085) ** 2)); };
  return sweep(() => ({ w, h }), { b, exp: 4.5, K: 96, seg: 720, bump: (t, z) => { const u = t * n / (2 * PI), v = z / c; return -h * .42 * Math.min(1, gr(u + v) + gr(u - v)); } }); }
function hive(b, h, n) { const { t, len } = even(n, b, h), k = len / n, g = lathe(k * .56, k * .34, k * .13, 6), z = k * .87;
  return G(sweep(() => ({ w: k * 2.5, h }), { b, exp: 5, mat: darkMat }), put(g, [...t.map(x => basis(x, b, h)), ...half(t).flatMap(x => [basis(x, b, h, z), basis(x, b, h, -z)])])); }
function viper(b, w, h, over, n) { const a = -over, e = 2 * PI + over, f = t => (t - a) / (e - a), zf = t => (f(t) - .5) * w * 2.1; // 비늘이 이어지며 머리와 꼬리가 엇갈린다
  const tap = u => Math.min(1, .3 + u * 7) * Math.min(1, .25 + (1 - u) * 14) * (1 + .3 * Math.exp(-(((u - .94) / .035) ** 2)));
  const g = G(sweep(t => { const q = Math.abs(Math.sin(f(t) * n * PI)) ** .55; return { w: w * tap(f(t)) * (.72 + .28 * q), h: h * (.55 + .45 * q), z: zf(t) }; }, { b, from: a, to: e, exp: 2.6, seg: 900 })), L = [];
  for (let i = 0; i < n; i++) { const u = (i + .5) / n, t = a + u * (e - a); if (u < .16 || u > .84) for (const k of [-.22, .22]) { const { p, n: o } = at(t, b); L.push([p.addScaledVector(o, h * .98).setZ(zf(t) + k * w * tap(u)), o, w * .13 * tap(u)]); } }
  return g.add(gems('small', L)); }
const clover = (() => { const P = [], q = .5; for (let i = 0; i < 120; i++) { const a = i / 120 * 2 * PI; let r = 0; for (let k = 0; k < 4; k++) { const c = Math.cos(a - k * PI / 2 - PI / 4) * .56, d = q * q - .56 * .56 + c * c; if (d > 0) r = Math.max(r, c + Math.sqrt(d)); } P.push(new T.Vector2(Math.sin(a) * r, Math.cos(a) * r)); } return P; })();
function alhambra() { const s = .25, r = .06, g = G(), c = [0, 1, 2, 3, 4].map(i => i * 2 * PI / 5), O = [], half5 = .27; // 네잎 모티브 5개
  const face = new T.ExtrudeGeometry(new T.Shape(clover), { depth: .12, bevelEnabled: false, curveSegments: 4 }).rotateX(-PI / 2).scale(s * .86, s * .72, s * .86).translate(0, .004, 0), back = new T.ExtrudeGeometry(new T.Shape(clover), { depth: .1, bevelEnabled: false }).rotateX(-PI / 2).scale(s, s * .6, s);
  const M = c.map(t => basis(t, B, r, 0, PI / 4)); let L = 0; const beadsAt = [], tmp = new T.Matrix4(); clover.forEach((p, i) => { if (i % 3 === 0) beadsAt.push(V(p.x * s * .95, s * .07, p.y * s * .95)); });
  for (const m of M) for (const q of beadsAt) O.push(m.clone().multiply(tmp.makeTranslation(q.x, q.y, q.z)));
  const lk = even(74, B, r).t.filter(t => c.every(x => Math.abs(Math.atan2(Math.sin(t - x), Math.cos(t - x))) > half5 * (Math.abs(Math.cos(x)) < .5 ? 1.25 : .95)));
  return g.add(put(back, M), put(face, M, inlayMat), put(dot(.017), O), put(new T.TorusGeometry(.026, .008, 8, 18).scale(1.35, 1, 1), lk.map((t, i) => basis(t, B, r).multiply(tmp.makeRotationX(i % 2 ? .8 : -.8))))); }
function links(n, r, geo, tilt) { const { t, len } = even(n, B, r), Q = new T.Matrix4(); return put(geo(len / n), t.map((a, i) => basis(a, B, r).multiply(Q.makeRotationX(i % 2 ? tilt : PI - tilt)))); }
const oval = (L, w, d) => { const c = []; for (let i = 0; i < 40; i++) { const a = i / 40 * 2 * PI, f = Math.max(0, L / 2 + d - w); c.push(V(Math.cos(a) * w + Math.sign(Math.cos(a)) * f, Math.sin(a) * w)); } return new T.CatmullRomCurve3(c, true); };

// [브랜드, 이름, 재료('gem'|'inlay'|''), 모델]
export const RINGS = {
  love: ['cartier', '러브', '', () => love(1, .6, .15, 7, .17)],
  clash: ['cartier', '클래쉬', '', () => clash(1, .66, .12, 22)],
  clou: ['cartier', '저스트 앵 끌루', '', () => nail(1, .2, .34)],
  trinity: ['cartier', '트리니티', '', () => G(...['rose', 'white', 'yellow'].map((k, i) => { const m = sweep(() => ({ w: .3, h: .13 }), { exp: 2.1, mat: fixed[k] }), a = i * 2 * PI / 3 + .4; m.quaternion.setFromAxisAngle(V(Math.cos(a), Math.sin(a)), .17); m.scale.setScalar(1.03); return m; }))],
  perlee: ['vca', '뻬를리', 'gem', () => { const { t } = even(44, 1, .06), s = even(27, 1, .12), z = .21; return G(sweep(() => ({ w: .4, h: .1 }), { exp: 5 }), put(dot(.078), t.flatMap(x => [basis(x, 1, .07, z), basis(x, 1, .07, -z)])), gems('small', line(s.t, 1, .13, .118))); }],
  setting: ['tiffany', '티파니 세팅', 'gem', () => { const y = 1.37, r = .37, g = G(sweep(t => ({ w: .15 + .05 * (1 - Math.cos(t)) / 2, h: .12 })), gems('full', [[V(0, y), V(0, 1), r]]));
    for (let i = 0; i < 6; i++) { const a = i * PI / 3 + .52, q = (k, h) => V(Math.sin(a) * k, h, Math.cos(a) * k); g.add(tube([q(.07, 1.06), q(.24, 1.2), q(.375, y - .02), q(.355, y + .07)], .026), ball(q(.345, y + .075), .034)); }
    const h = new T.Mesh(new T.TorusGeometry(.22, .02, 8, 40), metalMat); h.rotation.x = PI / 2; h.position.y = 1.19; return g.add(h); }],
  twire: ['tiffany', 'T 와이어', '', () => wire(1, .15, .62, .24)],
  bzero: ['bulgari', '비제로원', '', () => G(sweep(() => ({ w: .9, h: .08 })), ...[-.52, .52].map(z => sweep(() => ({ w: .16, h: .24, z }), { exp: 7 })), ...[-.27, 0, .27].map(z => sweep(t => ({ w: .24, h: .12, r: .07, z: z + .0 }), { exp: 2 })))],
  viper: ['bulgari', '세르펜티 바이퍼', 'gem', () => viper(1, .42, .15, .55, 23)],
  quatre: ['boucheron', '콰트로 클래식', 'gem', () => { const w = .24, z = i => (i - 1.5) * .245, n = 26, c = even(30, 1, .14), k = c.len / 30;
    return G(sweep(() => ({ w, h: .15, z: z(0) }), { exp: 5, mat: fixed.brown, seg: 900, bump: t => -.03 * (.5 + .5 * Math.cos(t * 60)) }), sweep(() => ({ w, h: .1, z: z(1) }), { exp: 5, mat: fixed.white }), gems('small', line(even(n, 1, .14).t, 1, .14, .118).map(l => (l[0].z = z(1), l))),
      sweep(() => ({ w, h: .1, z: z(2) }), { exp: 5, mat: fixed.yellow }), put(new T.ConeGeometry(k * .7, .1, 4).rotateY(PI / 4), c.t.map(x => basis(x, 1, .13, z(2))), fixed.yellow), ...[-.06, .06].map(q => sweep(() => ({ w: .13, h: .16, z: z(3) + q }), { exp: 2, mat: fixed.rose }))); }],
  crush: ['chanel', '코코 크러쉬', '', () => quilt(1, .62, .17, 13)],
  bee: ['chaumet', '비 드 쇼메', '', () => hive(1, .1, 25)],
  josephine: ['chaumet', '조세핀 아그레뜨', 'gem', () => { const zf = t => { const d = Math.abs(Math.atan2(Math.sin(t), Math.cos(t))); return .5 * Math.max(0, 1 - Math.sqrt(d * d + .004) / .75); }, ts = Array.from({ length: 15 }, (_, i) => (i - 7) * .115).filter(t => Math.abs(t) > .02);
    const L = ts.map(t => { const { p, n } = at(t); return [p.addScaledVector(n, .135).setZ(zf(t)), n, .068]; }), s = V(0, 1.24, .12), g = G(sweep(t => ({ w: .15, h: .12, z: zf(t) }), { seg: 360 }), gems('small', L, clear), gems('full', [[s, V(0, 1), .27]]));
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4, q = (k, h) => V(Math.sin(a) * k, h, s.z + Math.cos(a) * k); g.add(tube([q(.1, 1.02), q(.2, 1.12), q(.275, 1.23), q(.255, 1.29)], .02)); } return g; }],
};
export const BRACES = {
  love: ['cartier', '러브', '', () => love(B, .2, .055, 10, .062)],
  clash: ['cartier', '클래쉬', '', () => clash(B, .21, .045, 58)],
  clou: ['cartier', '저스트 앵 끌루', '', () => nail(B, .115, .2)],
  alhambra: ['vca', '빈티지 알함브라', 'inlay', alhambra],
  perlee: ['vca', '뻬를리', 'gem', () => { const { t } = even(100, B, .03), s = even(62, B, .05), z = .075; return G(sweep(() => ({ w: .14, h: .045 }), { b: B, exp: 5 }), put(dot(.029), t.flatMap(x => [basis(x, B, .032, z), basis(x, B, .032, -z)])), gems('small', line(s.t, B, .058, .043))); }],
  hardwear: ['tiffany', '하드웨어 링크', '', () => links(20, .08, L => new T.TubeGeometry(oval(L * .92, .075, .028), 64, .027, 12, true), .7)],
  twire: ['tiffany', 'T 와이어', '', () => wire(B, .06, .24, .16)],
  viper: ['bulgari', '세르펜티 바이퍼', 'gem', () => viper(B, .2, .075, .3, 37)],
  ancre: ['hermes', '샹당크르', '', () => { const g = links(17, .09, L => new T.TubeGeometry(oval(L * .95, .095, .02), 64, .022, 12, true), .55), bar = links(17, .09, () => new T.CylinderGeometry(.017, .017, .18, 12), .55); return G(g, bar); }],
  force: ['fred', '포스텐', '', () => { const g = G(), n = 300; for (let k = 0; k < 6; k++) { const P = []; for (let i = 0; i < n; i++) { const t = .2 + (2 * PI - .4) * i / (n - 1), a = 34 * t + k * PI / 3, { p, n: o } = at(t, B); P.push(p.addScaledVector(o, .06 + .03 * Math.cos(a)).setZ(.03 * Math.sin(a))); } g.add(tube(P, .0175, fixed.steel, false, 700)); }
    const u = new T.Mesh(new T.TubeGeometry(oval(.36, .1, .03), 80, .03, 14, true).rotateX(PI / 2), metalMat); u.applyMatrix4(basis(0, B, .07)); g.add(u);
    for (const s of [1, -1]) { const m = new T.Mesh(new T.CapsuleGeometry(.032, .2, 6, 14).rotateX(PI / 2), metalMat); m.applyMatrix4(basis(s * .2, B, .065)); g.add(m); } return g; }],
  crush: ['chanel', '코코 크러쉬', '', () => quilt(B, .2, .06, 32)],
  bee: ['chaumet', '비 드 쇼메', '', () => hive(B, .035, 62)],
};
export const BRANDS = { all: ['전체'], cartier: ['까르띠에'], vca: ['반클리프 아펠'], tiffany: ['티파니'], bulgari: ['불가리'], boucheron: ['부쉐론'], chanel: ['샤넬'], chaumet: ['쇼메'], hermes: ['에르메스'], fred: ['프레드'] };
export const WRIST_RATIO = B;

// 스튜디오 조명을 금속 반사용 환경맵으로 굽는다
export function studioEnv(renderer) {
  const rt = new T.WebGLRenderTarget(2048, 1024, { type: T.HalfFloatType }), q = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ depthTest: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u;${STUDIO} void main(){float a=(u.x-.5)*6.2831853,b=(u.y-.5)*3.14159265;gl_FragColor=vec4(studio(vec3(cos(b)*cos(a),sin(b),cos(b)*sin(a))),1.);}` }));
  q.frustumCulled = false; const s = new T.Scene(); s.add(q); renderer.setRenderTarget(rt); renderer.render(s, new T.Camera()); renderer.setRenderTarget(null);
  rt.texture.mapping = T.EquirectangularReflectionMapping; const p = new T.PMREMGenerator(renderer), t = p.fromEquirectangular(rt.texture).texture; p.dispose(); rt.dispose(); return t;
}

// 틈새 음영(AO): 48방향에서 깊이를 찍어, 정점마다 막히지 않은 방향의 비율을 구해 색으로 굽는다
const COLS = 8, ROWS = 6, TILE = 256, DIRS = Array.from({ length: COLS * ROWS }, (_, i) => { const y = 1 - 2 * (i + .5) / (COLS * ROWS), a = i * 2.39996, r = Math.sqrt(1 - y * y); return new T.Vector3(r * Math.cos(a), y, r * Math.sin(a)); });
let aoRT, aoBuf, aoScene; const depthMat = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide, blending: T.NoBlending });
export function bakeAO(renderer, group) {
  if (group.isMesh) group = G(group);
  group.updateMatrixWorld(true); const metals = [];
  group.traverse(o => { if (o.isMesh && !o.material.isShaderMaterial) metals.push(o); });
  for (const o of metals) { // 반복 부품을 한 덩어리로 편다
    const g = o.geometry, n = o.isInstancedMesh ? o.count : 1, P = g.attributes.position, N = g.attributes.normal, c = P.count, I = g.index?.array, m = I ? I.length : c;
    const pos = new Float32Array(c * n * 3), nor = new Float32Array(c * n * 3), idx = new Uint32Array(m * n), M = new T.Matrix4(), K = new T.Matrix3(), v = new T.Vector3();
    for (let k = 0; k < n; k++) { if (o.isInstancedMesh) { o.getMatrixAt(k, M); M.premultiply(o.matrixWorld); } else M.copy(o.matrixWorld); K.getNormalMatrix(M);
      for (let i = 0; i < c; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M).toArray(pos, (k * c + i) * 3); v.fromBufferAttribute(N, i).applyMatrix3(K).normalize().toArray(nor, (k * c + i) * 3); }
      for (let i = 0; i < m; i++) idx[k * m + i] = k * c + (I ? I[i] : i); }
    const G2 = new T.BufferGeometry(); G2.setAttribute('position', new T.BufferAttribute(pos, 3)); G2.setAttribute('normal', new T.BufferAttribute(nor, 3)); G2.setIndex(new T.BufferAttribute(idx, 1));
    const b = new T.Mesh(G2, o.material); b.frustumCulled = false; o.parent.remove(o); group.add(b); g.dispose(); o.userData.b = b;
  }
  aoRT ??= new T.WebGLRenderTarget(COLS * TILE, ROWS * TILE); aoBuf ??= new Uint8Array(COLS * ROWS * TILE * TILE * 4); aoScene ??= new T.Scene();
  const R = 1.75, cam = new T.OrthographicCamera(-R, R, R, -R, 0, 2 * R), views = [], parent = group.parent, clear = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha(), auto = renderer.autoClear;
  aoScene.add(group); aoScene.overrideMaterial = depthMat; renderer.setClearColor(0xffffff, 1); renderer.autoClear = false; aoRT.scissorTest = false; aoRT.viewport.set(0, 0, aoRT.width, aoRT.height); renderer.setRenderTarget(aoRT); renderer.clear();
  DIRS.forEach((d, i) => { cam.position.copy(d).multiplyScalar(R); cam.up.set(0, Math.abs(d.y) > .9 ? 0 : 1, Math.abs(d.y) > .9 ? 1 : 0); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    aoRT.viewport.set(i % COLS * TILE, (i / COLS | 0) * TILE, TILE, TILE); renderer.setRenderTarget(aoRT); renderer.render(aoScene, cam); views.push(cam.matrixWorldInverse.clone().elements); });
  renderer.readRenderTargetPixels(aoRT, 0, 0, aoRT.width, aoRT.height, aoBuf); renderer.setRenderTarget(null); renderer.setClearColor(clear, alpha); renderer.autoClear = auto; aoScene.remove(group); parent?.add(group);
  const W = COLS * TILE, s = TILE / 2 / R, dep = new Float32Array(aoBuf.length / 4); // three.js RGBA 깊이 풀기
  for (let i = 0; i < dep.length; i++) { const k = i * 4; dep[i] = aoBuf[k] === 255 && aoBuf[k + 1] === 255 ? 9 : (aoBuf[k] + aoBuf[k + 1] / 256 + aoBuf[k + 2] / 65536) / 256 * 2 * R; }
  for (const o of metals) { const g = o.userData.b.geometry, p = g.attributes.position.array, n = g.attributes.normal.array, c = new Float32Array(p.length); delete o.userData.b;
    for (let i = 0; i < p.length; i += 3) { let a = 0, t = 0; const x = p[i] + n[i] * .008, y = p[i + 1] + n[i + 1] * .008, z = p[i + 2] + n[i + 2] * .008;
      for (let j = 0; j < DIRS.length; j++) { const d = DIRS[j], w = n[i] * d.x + n[i + 1] * d.y + n[i + 2] * d.z; if (w < .08) continue; const e = views[j]; t += w;
        const u = (e[0] * x + e[4] * y + e[8] * z + e[12] + R) * s | 0, v = (e[1] * x + e[5] * y + e[9] * z + e[13] + R) * s | 0, h = -(e[2] * x + e[6] * y + e[10] * z + e[14]);
        if (dep[((j / COLS | 0) * TILE + v) * W + j % COLS * TILE + u] > h - .022) a += w; }
      const q = t ? a / t : 1; c[i] = q ** .95; c[i + 1] = q ** 1.0; c[i + 2] = q ** 1.06; } // 금끼리 되비쳐 틈은 더 붉고 진하다
    g.setAttribute('color', new T.BufferAttribute(c, 3)); }
  return group;
}

// 카메라로 찍은 듯한 마무리: 밝은 곳의 빛 번짐, 톤, 센서 노이즈
export function cameraLook(R) {
  const opt = { type: T.HalfFloatType, depthBuffer: false }, main = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }), A = [0, 1].map(() => new T.WebGLRenderTarget(4, 4, opt)), C = [0, 1].map(() => new T.WebGLRenderTarget(4, 4, opt));
  const VS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', mk = (f, un) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u;' + f, uniforms: un, depthTest: false, depthWrite: false, blending: T.NoBlending });
  const pick = mk('uniform sampler2D t;uniform vec2 p;void main(){vec3 c=vec3(0);for(int i=0;i<4;i++)for(int j=0;j<4;j++){vec4 s=texture2D(t,u+(vec2(i,j)-1.5)*p);c+=min(max(s.rgb-2.2,0.),4.);}gl_FragColor=vec4(c/16.,1.);}', { t: { value: null }, p: { value: new T.Vector2() } });
  const blur = mk('uniform sampler2D t;uniform vec2 p;void main(){vec3 c=vec3(0);float w=0.;for(int i=-6;i<=6;i++){float g=exp(-float(i*i)/14.);c+=texture2D(t,u+p*float(i)).rgb*g;w+=g;}gl_FragColor=vec4(c/w,1.);}', { t: { value: null }, p: { value: new T.Vector2() } });
  const out = mk(`uniform sampler2D t,a,b;uniform float g,s;uniform vec2 lv;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+s)*43758.5453);}
    void main(){vec4 m=texture2D(t,u);gl_FragColor=vec4(m.a>.001?m.rgb/m.a:vec3(0),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec3 c=lv.x+gl_FragColor.rgb*(lv.y-lv.x);c+=g*(vec3(h(gl_FragCoord.xy),h(gl_FragCoord.xy+7.),h(gl_FragCoord.xy+13.))-.5)*(1.2-dot(c,vec3(.33)));
      vec3 f=texture2D(a,u).rgb*.4+texture2D(b,u).rgb*.28;f=mix(f,vec3(dot(f,vec3(.33))),.5);f=f/(1.+f);
      gl_FragColor=vec4(clamp(c,0.,1.)*m.a+f,max(m.a,max(f.r,max(f.g,f.b))));gl_FragColor.rgb=min(gl_FragColor.rgb,gl_FragColor.a);}`, { t: { value: main.texture }, a: { value: A[0].texture }, b: { value: C[0].texture }, g: { value: 0 }, lv: { value: new T.Vector2(0, 1) }, s: { value: 0 } });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), out), S = new T.Scene(), cam = new T.Camera(), size = new T.Vector2(); quad.frustumCulled = false; S.add(quad);
  const pass = (m, rt) => { quad.material = m; R.setRenderTarget(rt); R.render(S, cam); };
  const soft = (P, k) => { for (const [i, x, y] of [[0, k, 0], [1, 0, k]]) { blur.uniforms.t.value = P[i].texture; blur.uniforms.p.value.set(x / P[0].width, y / P[0].height); pass(blur, P[1 - i]); } };
  return (scene, camera, grain, lo = 0, hi = 1) => { out.uniforms.lv.value.set(lo, hi);
    R.getDrawingBufferSize(size); const w = size.x, h = size.y;
    if (main.width !== w || main.height !== h) { main.setSize(w, h); for (const [P, d] of [[A, 4], [C, 12]]) for (const r of P) r.setSize(Math.max(1, w / d | 0), Math.max(1, h / d | 0)); }
    R.setRenderTarget(main); R.render(scene, camera);
    for (const P of [A, C]) { pick.uniforms.t.value = main.texture; pick.uniforms.p.value.set(.25 / P[0].width, .25 / P[0].height); pass(pick, P[0]); soft(P, 1); }
    out.uniforms.g.value = grain; out.uniforms.s.value = Math.random() * 10; pass(out, null);
  };
}
