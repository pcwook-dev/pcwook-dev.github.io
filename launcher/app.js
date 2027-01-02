{
const $ = id => document.getElementById(id);
let H = 1280; const W = 720, R = 6371000, D2R = Math.PI / 180;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// 이름, 무게(kg), 최고 높이(m), 비행 시간(초), 올라갈 때 대사, 내려올 때 대사
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
// 지난번에 정상적으로 끝나지 않았으면(메모리 부족으로 탭이 닫힘) 더 가벼운 설정으로 연다
let crashed = false, lite = false; try { crashed = localStorage.getItem('running') === '1'; lite = phone && (crashed || localStorage.getItem('lite') === '1' || navigator.deviceMemory <= 3); localStorage.removeItem('running'); if (crashed && phone) localStorage.setItem('lite', '1'); } catch { }
const mark = on => { try { on ? localStorage.setItem('running', '1') : localStorage.removeItem('running'); } catch { } };
addEventListener('pagehide', () => mark(false)); addEventListener('pageshow', () => { if (typeof busy !== 'undefined' && busy) mark(true); });
const Q = lite ? .9 : phone ? 1.1 : 1.5; // 그림 해상도
const SEESAW = [
  ['쌀 한 가마', 80, 2, 1.7, '오, 가볍게 뜨네', ''],
  ['호랑이', 240, 9, 2.4, '얘가 왜 여기 있어?', ''],
  ['한우', 720, 45, 3.1, '소는 반칙이지!', '우리 동네 다 보인다'],
  ['승합차', 2160, 110, 4.2, '사람 살려!', '저기 우리 집 아니야?'],
  ['코끼리', 6480, 260, 5, '코끼리는 어디서 났어!', '길이 실처럼 보여'],
  ['레미콘', 19440, 620, 5.6, '어디까지 가는 거야!', '귀가 먹먹해'],
  ['향고래', 58320, 1700, 6.2, '고래가 왜 하늘에서 떨어져!', '구름까지 뚫었어'],
  ['여객기', 174960, 12000, 6.8, '비행기 높이까지 왔어!', '이제 그만할래'],
  ['동네 뒷산', null, 650000, 10.5, '산은 진짜 아니잖아!', '나 집에 갈래']
];
const JUMP = [
  ['', 0, 2, 1.3, '', ''], ['', 0, 6, 1.7, '', ''], ['', 0, 18, 2.2, '어? 좀 높은데?', ''], ['', 0, 54, 2.8, '우리 동네 다 보인다', ''],
  ['', 0, 162, 3.5, '집들이 장난감 같아', '내려가는 게 더 무서워!'], ['', 0, 486, 4.2, '방방이 안 보여!', '제대로 떨어지는 거 맞아?'], ['', 0, 1458, 5, '어디까지 가는 거야', '이거 언제 내려가'],
  ['', 0, 4374, 5.8, '구름 뚫는다!', '제발 살살 내려줘']
];
// 처음 PAN초 동안 동네를 한 바퀴 둘러본다. 손대면 멈추고 직접 둘러볼 수 있다
const FLY = 60, PAN = 9, LOOK0 = 16; let lookH = LOOK0, lookTilt = .02; let baseYaw = 0, panAng = 0, lookPitch = 0, manual = false;
let STEPS, DROP, LAND, TOTAL, mode = 'seesaw';
function setMode(m) { mode = m; STEPS = m === 'seesaw' ? SEESAW : JUMP; [DROP, LAND] = m === 'jump' ? [.45, .3] : [1.25, .75]; let t = PAN + 1.2; for (const s of STEPS) { s.t0 = t; t += DROP + s[3] + LAND; } TOTAL = m === 'fly' ? PAN + FLY + 4 : t + 2; }
setMode('seesaw');

const fitYard = (bs, spot, yaw) => {
  const k = clamp((spot.c - 1) / 15, .42, 1); pad.scale.setScalar(k); rim.scale.setScalar(k); pad.position.z = rim.position.z = lerp(-2.7, -4, (k - .42) / .58); play.visible = k > .85;
  const c = Math.cos(yaw), s = Math.sin(yaw); for (const T of trees) { const { x, z } = T.userData, wx = x * c - z * s + spot.x, wz = x * s + z * c + spot.z; T.visible = !(Math.abs(Math.atan2(x, -z)) < .45 && bs?.length) && (!bs || clear(bs, wx, wz) > 2.5); }
};
/* ---------- 장면 ---------- */
const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); gl.setClearColor(0x000000, 0);
gl.setSize(W * Q, H * Q, false); gl.outputColorSpace = THREE.SRGBColorSpace;
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(78, W / H, .05, 3e7);
cam.rotation.order = 'YXZ';
const hemi = new THREE.HemisphereLight(0xdcecff, 0x9a8f7a, 1.7); scene.add(hemi); let dusk = false;
const sun = new THREE.DirectionalLight(0xfff1d8, 2.6); sun.position.set(14, 26, 10); sun.castShadow = true;
sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 70 }); scene.add(sun);

const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 48), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthTest: false, depthWrite: false, uniforms: { lo: { value: new THREE.Color() }, hi: { value: new THREE.Color() }, dip: { value: 0 }, sp: { value: 0 } },
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform float dip,sp;uniform vec3 lo,hi;void main(){float e=asin(normalize(d).y)+dip;
    vec3 c=mix(lo,hi,smoothstep(-.02,.75,e));
    float g=exp(-max(e,0.)*mix(4.,26.,sp));vec3 s=mix(vec3(.004,.008,.025),vec3(.42,.70,1.),g);gl_FragColor=vec4(mix(c,s,sp),1.);}`
})); sky.renderOrder = -100; sky.frustumCulled = false; scene.add(sky);

const starPos = new Float32Array(2400); for (let i = 0; i < 800; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(9); starPos.set([v.x, v.y, v.z], i * 3); }
const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(starPos, 3)),
  new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false }));
stars.renderOrder = -99; stars.frustumCulled = false; scene.add(stars);

const world = new THREE.Group(); scene.add(world);
/* ---------- 위성사진 지면: 확대 단계별 조각을 지구 곡면 위에 겹침 ---------- */
const haze = { value: 20000 }, tint = { value: new THREE.Color(1, 1, 1) }, hazeCol = { value: new THREE.Color(.78, .88, .96) }, N = 6;
const gMat = (tex, edge) => new THREE.ShaderMaterial({
  blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false, uniforms: { tint, map: { value: tex }, haze, hazeCol, edge: { value: edge } },
  vertexShader: 'varying vec2 u;varying float d;void main(){u=uv;vec4 p=modelViewMatrix*vec4(position,1.);d=length(p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader: `uniform sampler2D map;uniform float haze,edge;uniform vec3 hazeCol,tint;varying vec2 u;varying float d;
    void main(){vec4 t=texture2D(map,u);vec2 q=min(u,1.-u);float a=mix(1.,smoothstep(0.,.1,min(q.x,q.y)),edge);
    vec3 c=(t.rgb-.03)*1.1*tint;gl_FragColor=vec4(mix(c,hazeCol,(1.-exp(-d/haze))*.8),t.a*a);}`
});
const sea = new THREE.Mesh(new THREE.SphereGeometry(R * .9995, 96, 64), new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false, uniforms: { haze, hazeCol },
  vertexShader: 'varying float d;void main(){vec4 p=modelViewMatrix*vec4(position,1.);d=length(p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader: 'uniform float haze;uniform vec3 hazeCol;varying float d;void main(){gl_FragColor=vec4(mix(vec3(.04,.10,.19),hazeCol,(1.-exp(-d/haze))*.8),1.);}'
})); sea.position.y = -R; sea.renderOrder = -60; sea.frustumCulled = false; scene.add(sea);

const tileURL = (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}?blankTile=false`;
const merc = (lat, lon, n) => [(lon + 180) / 360 * n, (1 - Math.asinh(Math.tan(lat * D2R)) / Math.PI) / 2 * n];
const loadImg = src => new Promise(res => {
  const im = new Image(); im.crossOrigin = 'anonymous'; const t = setTimeout(() => { im.onload = im.onerror = null; res(null); }, 15000);
  im.onload = () => { clearTimeout(t); res(im); }; im.onerror = () => { clearTimeout(t); res(null); }; im.src = src;
});
function setDusk(v) { dusk = v; const q = sky.material.uniforms; q.lo.value.setRGB(...(v ? [1, .70, .48] : [.80, .90, .97])); q.hi.value.setRGB(...(v ? [.36, .33, .58] : [.20, .47, .83]));
  tint.value.setRGB(...(v ? [1.02, .80, .70] : [1, 1, 1])); sun.color.set(v ? 0xffa566 : 0xfff1d8); sun.position.set(...(v ? [16, 10, -16] : [14, 26, 10])); hemi.intensity = v ? 1.35 : 1.7; hemi.color.set(v ? 0xffd9cc : 0xdcecff); }
let ground = [], loadId = 0;
async function loadGround(lat, lon, onProg) {
  const id = ++loadId; for (const m of ground) { world.remove(m); m.geometry.dispose(); m.material.uniforms.map.value.dispose(); m.material.dispose(); } ground = [];
  const zs = [4, 6, 8, 10, 12, 14, 16, 18], jobs = [], all = zs.length * N * N; let done = 0, ok = 0;
  const s0 = Math.sin(lat * D2R), c0 = Math.cos(lat * D2R);
  for (const [li, z] of zs.entries()) {
    const n = 2 ** z, [cx, cy] = merc(lat, lon, n), x0 = Math.round(cx) - N / 2, y0 = Math.round(cy) - N / 2;
    const c = document.createElement('canvas'); c.width = c.height = N * 256; const g = c.getContext('2d');
    const geo = new THREE.PlaneGeometry(1, 1, 48, 48), p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const mx = x0 + uv.getX(i) * N, my = y0 + (1 - uv.getY(i)) * N;
      const la = Math.atan(Math.sinh(Math.PI * (1 - 2 * my / n))), dl = (mx / n * 360 - 180 - lon) * D2R, sl = Math.sin(la), cl = Math.cos(la);
      const up = -2 * Math.sin((la - lat * D2R) / 2) ** 2 - 2 * c0 * cl * Math.sin(dl / 2) ** 2;
      p.setXYZ(i, R * cl * Math.sin(dl), R * up, -R * (c0 * sl - s0 * cl * Math.cos(dl)));
    }
    const tex = new THREE.CanvasTexture(c); tex.anisotropy = gl.capabilities.getMaxAnisotropy(); tex.colorSpace = THREE.NoColorSpace;
    const m = new THREE.Mesh(geo, gMat(tex, 1)); m.renderOrder = -50 + li; m.frustumCulled = false; world.add(m); ground.push(m);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const y = y0 + j; if (y < 0 || y >= n) { done++; continue; }
      jobs.push(async () => {
        const src = tileURL(z, ((x0 + i) % n + n) % n, y), im = await loadImg(src) || (ok ? await loadImg(src) : null);
        if (id !== loadId) return; if (im) { g.drawImage(im, i * 256, j * 256, 256, 256); ok++; } onProg(++done / all);
      });
    }
  }
  let k = 0; await Promise.all(Array.from({ length: 12 }, async () => { while (k < jobs.length && id === loadId) await jobs[k++](); }));
  for (const m of ground) m.material.uniforms.map.value.needsUpdate = true;
  return id === loadId ? ok / jobs.length : -1;
}

/* ---------- 모델 도우미 ---------- */
const mats = {}; const mat = c => mats[c] ||= new THREE.MeshStandardMaterial({ color: c, roughness: .78 });
const add = (g, geo, c, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat(c)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
const box = (g, c, w, h, d, ...p) => add(g, new THREE.BoxGeometry(w, h, d), c, ...p);
const cyl = (g, c, r1, r2, h, ...p) => add(g, new THREE.CylinderGeometry(r1, r2, h, 20), c, ...p);
const ball = (g, c, rx, ry, rz, ...p) => { const m = add(g, new THREE.SphereGeometry(1, 24, 18), c, ...p); m.scale.set(rx, ry, rz); return m; };
const limb = (g, c, a, b, r, r2 = r) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A); const m = cyl(g, c, r2, r, d.length(), 0, 0, 0); m.position.copy(A.add(B).multiplyScalar(.5)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); ball(g, c, r2, r2, r2, ...b); return m; };
const eyes = (g, x, y, z, r = .05) => { for (const s of [-1, 1]) { ball(g, '#fff', r, r, r, s * x, y, z); ball(g, '#161616', r * .55, r * .6, r * .5, s * x, y, z + r * .65); } };
const wheels = (g, xs, zs, y, r) => { for (const x of xs) for (const z of zs) { cyl(g, '#1c1d20', r, r, .28, x, y, z, 0, 0, Math.PI / 2); cyl(g, '#c9ced4', r * .5, r * .5, .3, x, y, z, 0, 0, Math.PI / 2); } };

/* ---------- 놀이터 ---------- */
const yard = new THREE.Group(); scene.add(yard);
const sandC = document.createElement('canvas'); sandC.width = sandC.height = 512; { const g = sandC.getContext('2d'); g.fillStyle = '#d3b98d'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 16000; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(120,92,55,.16)' : 'rgba(255,244,214,.2)'; g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); } }
const sandT = new THREE.CanvasTexture(sandC); sandT.wrapS = sandT.wrapT = THREE.RepeatWrapping; sandT.repeat.set(7, 7); sandT.colorSpace = THREE.SRGBColorSpace;
const pad = new THREE.Mesh(new THREE.CircleGeometry(15, 64), new THREE.MeshStandardMaterial({ map: sandT, roughness: 1 })); pad.rotation.x = -Math.PI / 2; pad.position.set(0, .03, -4); pad.receiveShadow = true; yard.add(pad);
const rim = new THREE.Mesh(new THREE.TorusGeometry(15, .2, 10, 80), mat('#3c7fc0')); rim.rotation.x = Math.PI / 2; rim.position.set(0, .1, -4); yard.add(rim);
const trees = [], play = new THREE.Group(); yard.add(play);
for (let i = 0; i < 15; i++) { const a = i / 15 * 6.283 + .2, r = 17.5 + (i * 7 % 5), x = Math.sin(a) * r, z = -4 - Math.cos(a) * r, h = 2.2 + (i * 5 % 4) * .5, T = new THREE.Group(); T.userData = { x, z }; trees.push(T); yard.add(T); cyl(T, '#76543a', .16, .22, h, x, h / 2, z); ball(T, i % 3 ? '#4d8a3c' : '#6ba446', 1.7, 1.9, 1.7, x, h + 1, z); ball(T, '#5b9843', 1.1, 1.2, 1.1, x + .9, h + .5, z + .4); }
{ // 미끄럼틀과 그네
  const s = new THREE.Group(); s.position.set(-7.5, 0, -11); s.rotation.y = .5; play.add(s);
  for (const x of [-.9, .9]) for (const z of [-.9, .9]) cyl(s, '#f2b632', .08, .08, 3.6, x, 1.8, z); box(s, '#3c7fc0', 2, .12, 2, 0, 1.9, 0); add(s, new THREE.ConeGeometry(1.7, 1.1, 4), '#e2574c', 0, 4.1, 0, 0, Math.PI / 4);
  box(s, '#e2574c', .9, .08, 3.9, 0, .98, 2.5, .5); for (const x of [-.48, .48]) box(s, '#f2b632', .07, .28, 3.9, x, 1.08, 2.5, .5);
  const w = new THREE.Group(); w.position.set(7.5, 0, -12); w.rotation.y = -.5; play.add(w); cyl(w, '#3c7fc0', .07, .07, 4.2, 0, 2.9, 0, 0, 0, Math.PI / 2);
  for (const x of [-2.1, 2.1]) for (const a of [-.28, .28]) cyl(w, '#3c7fc0', .07, .07, 3.05, x, 1.45, a * 1.6, -a); for (const x of [-.9, .9]) { for (const d of [-.25, .25]) cyl(w, '#8d939a', .02, .02, 2.3, x + d, 1.75, 0); box(w, '#e2574c', .62, .07, .28, x, .6, 0); }
}
/* ---------- 찍은 자리의 실제 건물 (OpenStreetMap) ---------- */
const bld = new THREE.Group(); world.add(bld);
const wallTex = kind => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
  if (kind === 'glass') { g.fillStyle = '#5f7f95'; g.fillRect(3, 6, 122, 92); g.fillStyle = '#86a5b8'; g.fillRect(3, 6, 60, 92); g.fillStyle = '#d5d9dc'; g.fillRect(61, 6, 5, 92); }
  else if (kind === 'apt') { g.fillStyle = '#d2cdc2'; g.fillRect(0, 104, 128, 24); g.fillStyle = '#62798a'; g.fillRect(8, 20, 112, 66); g.fillStyle = '#f4f2ec'; g.fillRect(60, 20, 7, 66); g.fillRect(8, 64, 112, 4); }
  else { g.strokeStyle = 'rgba(70,50,40,.16)'; g.lineWidth = 2; for (let y = 0; y < 128; y += 10) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); } g.fillStyle = '#f1efe9'; g.fillRect(30, 26, 68, 62); g.fillStyle = '#566b7a'; g.fillRect(36, 32, 26, 50); g.fillRect(66, 32, 26, 50); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const wallMat = {}; for (const k of ['glass', 'apt', 'low']) wallMat[k] = new THREE.MeshStandardMaterial({ map: wallTex(k), vertexColors: true, roughness: .85, side: THREE.DoubleSide });
const TINT = { glass: ['#dfe6ea', '#c9d3d8', '#e9e4da'], apt: ['#f1ece0', '#e6e3dc', '#efe3d2', '#dfe4e6'], low: ['#b9775a', '#d8c6a8', '#c9c5bd', '#a8644c', '#e3dccb'] };
async function fetchBuildings(lat, lon) {
  const q = `[out:json][timeout:15];way[building](around:330,${lat.toFixed(6)},${lon.toFixed(6)});out tags geom;`;
  for (const h of ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']) try {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 14000), f = await fetch(h, { method: 'POST', body: new URLSearchParams({ data: q }), signal: c.signal }); if (!f.ok) { clearTimeout(t); continue; }
    const d = await f.json(); clearTimeout(t); const kx = D2R * R * Math.cos(lat * D2R), ky = D2R * R;
    return d.elements.filter(e => e.geometry?.length > 3).map(e => {
      const p = e.geometry.map(v => [(v.lon - lon) * kx, -(v.lat - lat) * ky]); const a = p[0], b = p[p.length - 1]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < .05) p.pop();
      let ar = 0, x = 0, z = 0; p.forEach((v, i) => { const w = p[(i + 1) % p.length]; ar += v[0] * w[1] - w[0] * v[1]; x += v[0]; z += v[1]; }); ar = Math.abs(ar / 2); const t = e.tags, r = e.id % 97 / 97;
      const ap = /apartments|residential|dormitory/.test(t.building), tall = parseFloat(t.height) || parseFloat(t['building:levels']) * 3; const hgt = tall > 1 ? Math.min(tall, 600) : t.building === 'apartments' && ar > 350 ? 39 : ar < 60 ? 3.2 : ar < 220 ? 6 + Math.round(r * 2) * 3 : ar < 700 ? 9 + Math.round(r * 3) * 3 : 12;
      return { p, ar, h: hgt, x: x / p.length, z: z / p.length, r, kind: hgt > 20 ? (ap || !/office|commercial|retail|hotel/.test(t.building) && hgt < 90 ? 'apt' : 'glass') : /office|commercial|retail|public|school/.test(t.building) ? 'glass' : 'low' };
    }).filter(b => b.ar > 12 && Math.hypot(b.x, b.z) < 285);
  } catch { }
  return null;
}
const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const distTo = (b, x, z) => { if (inside(b.p, x, z)) return 0; let m = 1e9; b.p.forEach((a, i) => { const c = b.p[(i + 1) % b.p.length], dx = c[0] - a[0], dz = c[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); m = Math.min(m, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)); }); return m; };
const clear = (bs, x, z) => bs.reduce((m, b) => Math.hypot(b.x - x, b.z - z) - Math.sqrt(b.ar) * 2.5 > m ? m : Math.min(m, distTo(b, x, z)), 99);
// 찍은 곳이 건물이면 바로 옆 빈터로 옮기고, 찍은 건물을 바라보게 한다
function findSpot(bs) {
  let best = { x: 0, z: 0, c: clear(bs, 0, 0) }; for (let r = 3; r <= 75 && best.c < 14; r += 3) for (let i = 0; i < r * 2; i++) { const a = i / (r * 2) * 6.2832, x = Math.sin(a) * r, z = Math.cos(a) * r, c = clear(bs, x, z); if (c > best.c + r * .02) best = { x, z, c }; if (best.c >= 14) break; } return best;
}
function buildTown(bs, lat, lon) {
  for (const m of [...bld.children]) { bld.remove(m); m.geometry.dispose(); } if (!bs) return;
  const W3 = { glass: [[], [], [], []], apt: [[], [], [], []], low: [[], [], [], []] }, rp = [], ru = [], n = 2 ** 18, [cx, cy] = merc(lat, lon, n), x0 = Math.round(cx) - N / 2, y0 = Math.round(cy) - N / 2, px = n / (2 * Math.PI * R * Math.cos(lat * D2R));
  for (const b of bs) {
    const [P, U, C, M] = W3[b.kind], col = new THREE.Color(TINT[b.kind][Math.floor(b.r * TINT[b.kind].length)]), fl = Math.max(1, Math.round(b.h / 3));
    let ori = 0; b.p.forEach((v, i) => { const w = b.p[(i + 1) % b.p.length]; ori += v[0] * w[1] - w[0] * v[1]; });
    b.p.forEach((v, i) => { let w = b.p[(i + 1) % b.p.length], a = v; if (ori > 0) [a, w] = [w, a]; const l = Math.hypot(w[0] - a[0], w[1] - a[1]); if (l < .1) return; const u = Math.max(1, Math.round(l / (b.kind === 'low' ? 3.4 : 3.8))), nx = -(w[1] - a[1]) / l, nz = (w[0] - a[0]) / l;
      for (const [q, y, uu, vv] of [[a, 0, 0, 0], [w, 0, u, 0], [w, b.h, u, fl], [a, 0, 0, 0], [w, b.h, u, fl], [a, b.h, 0, fl]]) { P.push(q[0], y, q[1]); U.push(l < 1.6 ? .02 : uu, vv); C.push(col.r, col.g, col.b); M.push(nx, 0, nz); } });
    const v2 = b.p.map(v => new THREE.Vector2(v[0], v[1])); for (const f of THREE.ShapeUtils.triangulateShape(v2, [])) for (const k of f) { const v = b.p[k]; rp.push(v[0], b.h, v[1]); ru.push((cx + v[0] * px - x0) / N, 1 - (cy + v[1] * px - y0) / N); }
  }
  for (const k in W3) { const [P, U, C, M] = W3[k]; if (!P.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)).setAttribute('color', new THREE.Float32BufferAttribute(C, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(M, 3)); bld.add(new THREE.Mesh(g, wallMat[k])); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)).setAttribute('uv', new THREE.Float32BufferAttribute(ru, 2)); const src = ground[ground.length - 1].material, rm = new THREE.ShaderMaterial({ uniforms: { ...src.uniforms, edge: { value: 0 } }, vertexShader: src.vertexShader, fragmentShader: src.fragmentShader, side: THREE.DoubleSide }); bld.add(new THREE.Mesh(g, rm));
}

/* ---------- 브이월드 실사 3D: 보이지 않는 창에서 지도를 그리고 그 그림을 배경으로 쓴다 ---------- */
let real = null, realOn = false;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let engine = null, busy = false, warmId = 0;
// 지도 엔진은 한 번만 연다. 지도에서 자리를 고르는 동안 미리 열어 둔다
function openEngine(key, lat, lon) {
  return engine ||= (async () => {
    window.vworldKey = key; window.vworldStart = [lon, lat]; const f = document.createElement('iframe'); f.src = 'vworld.html?v=3'; f.title = '실사 지도'; f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
    f.style.cssText = `position:fixed;left:0;top:0;width:${W * Q}px;height:${H * Q}px;border:0;opacity:.01;pointer-events:none;z-index:-1`; document.body.append(f); real = { f, key };
    let v; for (let i = 0; i < 300 && !(v = f.contentWindow?.ws3d?.viewer)?.scene; i++) { if (f.contentWindow?.vwError) throw Error('key'); await sleep(100); } if (!v?.scene) throw Error('time');
    const C = f.contentWindow.Cesium || f.contentWindow.ws3d.common, m = f.contentWindow.map3d, layer = n => { try { return m.getLayerElement(n); } catch { } };
    for (let i = 0; i < 30 && !layer('facility_build')?._tileset; i++) await sleep(100);
    for (const n of ['poi_base', 'poi_bound', 'hybrid_bound']) try { layer(n).hide(); } catch { }
    v.useDefaultRenderLoop = false; v.scene.requestRenderMode = false;
    try { v.useBrowserRecommendedResolution = true; v.resolutionScale = 1; v.scene.screenSpaceCameraController.enableInputs = false; v.scene.globe.tileCacheSize = lite ? 30 : phone ? 60 : 1000; v.scene.globe.preloadSiblings = !phone; v.scene.globe.preloadAncestors = true; v.scene.msaaSamples = phone ? 1 : 4; } catch { }
    try { C.RequestScheduler.maximumRequestsPerServer = phone ? 8 : 24; C.RequestScheduler.maximumRequests = phone ? 24 : 80; } catch { }
    let T = null; try { const b = layer('facility_build'); b.show(); T = b._tileset || null; if (T) { T.skipLevelOfDetail = false; T.cullRequestsWhileMoving = false; T.foveatedTimeDelay = 0; T.maximumMemoryUsage = lite ? 48 : phone ? 96 : 512; T.dynamicScreenSpaceError = true; T.dynamicScreenSpaceErrorDensity = phone ? .004 : .00278; T.dynamicScreenSpaceErrorFactor = phone ? 24 : 6; T.preloadFlightDestinations = false; T.customShader = new C.CustomShader({ lightingModel: C.LightingModel.UNLIT, fragmentShaderText: 'void fragmentMain(FragmentInput fsInput, inout czm_modelMaterial material) { material.diffuse = material.diffuse * 0.9 + 0.025; }' }); } } catch { }
    v.scene.canvas.addEventListener('webglcontextlost', () => { if (realOn) { realOn = false; playing = false; show('pick'); busy = false; $('err').textContent = '기기 메모리가 부족해 실사 지도가 멈췄어요. 다른 앱을 닫고 다시 눌러 주세요.'; } closeReal(); });
    Object.assign(real, { v, C, S: v.scene, T }); detail(false); return real;
  })().catch(e => { closeReal(); throw e; });
}
// 처음엔 거칠게 빨리, 화면이 뜬 뒤에 선명하게
const fineB = lite ? 22 : phone ? 16 : 7, fineG = lite ? 3 : phone ? 2 : 1;
function detail(fine) { if (real.T) real.T.maximumScreenSpaceError = fine ? phone ? 12 : 7 : 20; real.S.globe.maximumScreenSpaceError = fine ? phone ? 1.5 : 1 : 2.5; }
async function warm() {
  const id = ++warmId, key = window.VWORLD_KEY; if (!key || busy) return; await sleep(500); if (id !== warmId || busy) return;
  try { await openEngine(key, sel.lat, sel.lon); } catch { return; }
  for (let i = 0; i < 60 && id === warmId && !busy && !$('pick').hidden; i++) { if (!i) { Object.assign(real, { lat: sel.lat, lon: sel.lon, g: real.S.globe.getHeight(real.C.Cartographic.fromDegrees(sel.lon, sel.lat)) || 0 }); lookReal(200, -Math.PI / 2, 0, 0); } renderReal(); await sleep(120); }
}
async function openReal(key, lat, lon, say) {
  say('실사 3D 지도를 열고 있어요', 3, 40); let done = false; const e = openEngine(key, lat, lon).finally(() => done = true); e.catch(() => { });
  while (!done) { if (cancelled) throw Error('cancel'); await sleep(60); } await e; detail(false);
  const { C, S } = real; Object.assign(real, { lat, lon, g: 0, yaw: 0 }); try { real.v.resize(); } catch { } S.camera.frustum.fov = cam.fov * D2R;
  real.v.resolutionScale = .5;
  // 위에서 내려다보며 높이를 재서, 건물에 막히지 않은 빈자리를 찾는다
  say('우리 동네 건물을 불러오고 있어요', 35, 70); real.g = await terrain(lat, lon); if (cancelled) throw Error('cancel'); lookReal(200, -Math.PI / 2, 0, 0); await settle(5000);
  const ky = D2R * R, kx = ky * Math.cos(lat * D2R), mpp = 2 * 200 * Math.tan(cam.fov * D2R / 2) / H, cell = 5, bs = [], k2 = S.canvas.clientWidth / W; renderReal();
  for (let j = -18; j <= 18; j++) for (let i = -14; i <= 14; i++) {
    const p = S.pickPosition(new C.Cartesian2((W / 2 + i * cell / mpp) * k2, (H / 2 + j * cell / mpp) * k2)); if (!p) continue; const q = C.Cartographic.fromCartesian(p), x = (q.longitude / D2R - lon) * kx, z = -(q.latitude / D2R - lat) * ky, t = S.globe.getHeight(q) ?? real.g, h = q.height - t;
    if (h > 2.2) bs.push({ x, z, h, ar: cell * cell, p: [[x - 2.5, z - 2.5], [x + 2.5, z - 2.5], [x + 2.5, z + 2.5], [x - 2.5, z + 2.5]] });
  }
  return bs;
}
// 땅 높이를 정확히 잰다. 못 재면 카메라가 땅속에 들어가 화면이 까맣게 된다
async function terrain(lat, lon) {
  const { C, S } = real, c = C.Cartographic.fromDegrees(lon, lat); try { const r = await Promise.race([C.sampleTerrainMostDetailed(S.terrainProvider, [c.clone()]), sleep(5000)]); if (r && Number.isFinite(r[0].height)) return r[0].height; } catch { }
  for (let i = 0; i < 60; i++) { const h = S.globe.getHeight(c); if (Number.isFinite(h) && S.globe.tilesLoaded) return h; lookReal(900 + real.g, -Math.PI / 2, 0, 0); renderReal(); await sleep(80); } return S.globe.getHeight(c) || 0;
}
// 지도를 못 받아 화면이 까맣거나 한 가지 색뿐인지 본다
const probe = document.createElement('canvas'); probe.width = 12; probe.height = 20; const probeX = probe.getContext('2d', { willReadFrequently: true });
function isBlack() { renderReal(); probeX.drawImage(real.S.canvas, 0, 0, 12, 20); const d = probeX.getImageData(0, 0, 12, 20).data; const g = []; for (let i = 0; i < d.length; i += 4) g.push((d[i] + d[i + 1] + d[i + 2]) / 3); const m = g.reduce((a, b) => a + b) / g.length, sd = Math.sqrt(g.reduce((a, b) => a + (b - m) ** 2, 0) / g.length); return m < 14 || sd < 5; }
function closeReal() { if (real) real.f.remove(); real = null; engine = null; realOn = false; }
function lookReal(h, pitch, heading, roll) { const { C, S, lat, lon } = real; if (realOn) { const t = S.globe.getHeight(C.Cartographic.fromDegrees(lon, lat)); if (t > real.g + .5) real.g = t; } const g = real.g; S.camera.setView({ destination: C.Cartesian3.fromDegrees(lon, lat, g + h), orientation: { heading, pitch: clamp(pitch, -Math.PI / 2, Math.PI / 2), roll } }); }
function renderReal() { real.v.render ? real.v.render() : real.S.render(); }
async function settle(ms) { const e = performance.now() + ms; let calm = 0; while (performance.now() < e && calm < 3) { if (cancelled) throw Error('cancel'); renderReal(); let ok = real.S.globe.tilesLoaded; const P = real.S.primitives; for (let i = 0; i < P.length; i++) if (P.get(i).show !== false && P.get(i).tilesLoaded === false) ok = false; calm = ok ? calm + 1 : 0; await sleep(phone ? 110 : 70); } }
// 눈앞 풍경만 준비되면 시작하고, 나머지는 둘러보는 동안 받는다
async function warmReal(say) { say('동네 풍경을 펼치고 있어요', 65, 97); lookReal(lookH, lookTilt, real.yaw, 0); await settle(4500);
  for (let i = 0; i < 4 && isBlack(); i++) { lookH += 35; lookTilt = -.35; lookReal(lookH, lookTilt, real.yaw, 0); await settle(2500); } if (isBlack()) throw Error('black'); say('출발 준비 끝', 98); await fillBar(); real.v.resolutionScale = 1; }

/* ---------- 시소 ---------- */
const PIV = -2.7, LEN = 2.7, TILT = .2, see = new THREE.Group(); see.position.set(0, .78, PIV); const rig = new THREE.Group(); scene.add(rig); rig.add(see);
box(see, '#2f9c95', .42, .11, 5.9, 0, 0, 0); box(see, '#257f79', .3, .1, 5.7, 0, -.09, 0);
for (const s of [-1, 1]) { box(see, '#f4c542', .5, .09, .62, 0, .09, s * LEN); cyl(see, '#e9eef2', .035, .035, .46, 0, .3, s * (LEN - .62)); cyl(see, '#ef6a3a', .026, .026, .66, 0, .52, s * (LEN - .62), 0, 0, Math.PI / 2); }
for (const x of [-.32, .32]) { limb(rig, '#3c5fa8', [x, 0, PIV - .5], [x, .8, PIV], .06); limb(rig, '#3c5fa8', [x, 0, PIV + .5], [x, .8, PIV], .06); } cyl(rig, '#e9eef2', .05, .05, .8, 0, .76, PIV, 0, 0, Math.PI / 2);

/* ---------- 방방 ---------- */
const tramp = new THREE.Group(); tramp.position.z = -.3; scene.add(tramp); const TR = 2.3, TY = .8;
const netC = document.createElement('canvas'); netC.width = netC.height = 512; { const g = netC.getContext('2d'); g.fillStyle = '#24324a'; g.fillRect(0, 0, 512, 512); g.strokeStyle = 'rgba(255,255,255,.13)'; for (let i = 0; i < 512; i += 14) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); } g.strokeStyle = '#ffd84a'; g.lineWidth = 9; g.beginPath(); g.arc(256, 256, 74, 0, 7); g.stroke(); }
const netT = new THREE.CanvasTexture(netC); netT.colorSpace = THREE.SRGBColorSpace; netT.anisotropy = 8; const netG = new THREE.RingGeometry(.001, TR, 48, 14), netZ = Array.from({ length: netG.attributes.position.count }, (_, i) => 1 - (Math.hypot(netG.attributes.position.getX(i), netG.attributes.position.getY(i)) / TR) ** 2);
const net = new THREE.Mesh(netG, new THREE.MeshStandardMaterial({ map: netT, roughness: .9, side: THREE.DoubleSide })); net.rotation.x = -Math.PI / 2; net.position.y = TY; net.receiveShadow = true; tramp.add(net);
for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, m = add(tramp, new THREE.TorusGeometry(TR + .18, .2, 10, 5, Math.PI / 8 + .01), i % 2 ? '#ef6a3a' : '#f7f4ea', 0, TY + .02, 0, Math.PI / 2, 0, a); m.scale.z = .5; if (i % 4 === 0) cyl(tramp, '#8d99a6', .05, .05, TY, Math.cos(a) * (TR + .25), TY / 2, Math.sin(a) * (TR + .25)); }
const setNet = d => { const p = netG.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -d * netZ[i]); p.needsUpdate = true; netG.computeVertexNormals(); };

/* ---------- 떨어지는 것들 (아래가 y=0, 얼굴은 +z) ---------- */
const items = SEESAW.map(() => { const g = new THREE.Group(); g.visible = false; scene.add(g); return g; });
{ let g = items[0]; ball(g, '#e9dcc0', .42, .55, .32, 0, .52, 0); cyl(g, '#e9dcc0', .2, .1, .2, 0, 1.08, 0); cyl(g, '#c2452f', .13, .13, .05, 0, 1.02, 0); { const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d'); q.fillStyle = '#3f8a4a'; q.beginPath(); q.arc(64, 64, 60, 0, 7); q.fill(); q.fillStyle = '#fff'; q.font = 'bold 84px "Noto Sans KR","Noto Sans CJK KR","Malgun Gothic",sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('쌀', 64, 68); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.CircleGeometry(.2, 32), new THREE.MeshStandardMaterial({ map: t })); m.position.set(0, .55, .33); g.add(m); }
  g = items[1]; const O = '#ec8a2c', K = '#2a211c'; ball(g, O, .42, .62, .4, 0, .62, -.1); ball(g, '#fff3df', .28, .45, .2, 0, .58, .18); ball(g, O, .38, .34, .33, 0, 1.42, .08); ball(g, '#fff3df', .2, .14, .14, 0, 1.3, .33); ball(g, K, .06, .045, .05, 0, 1.38, .46); eyes(g, .15, 1.5, .34);
  for (const s of [-1, 1]) { ball(g, O, .12, .13, .07, s * .28, 1.72, .02); limb(g, O, [s * .3, .95, .1], [s * .2, .25, .45], .12, .11); ball(g, O, .2, .17, .33, s * .36, .17, .2); for (let i = 0; i < 3; i++) box(g, K, .16, .04, .05, s * .4, .6 + i * .22, .12, 0, s * .9, s * .2); } for (const x of [-.1, 0, .1]) box(g, K, .035, .16, .04, x, 1.72, .3, -.5); limb(g, O, [0, .2, -.4], [.6, .7, -.6], .07);
  g = items[2]; const B = '#b8692f'; ball(g, B, .62, .6, 1.05, 0, 1.25, -.3); ball(g, B, .32, .36, .42, 0, 1.75, .85); ball(g, '#e7bd94', .24, .2, .2, 0, 1.6, 1.2); for (const s of [-1, 1]) { ball(g, '#6b3a1c', .04, .04, .04, s * .09, 1.62, 1.39); add(g, new THREE.ConeGeometry(.06, .3, 10), '#efe3c8', s * .24, 2.12, .8, 0, 0, -s * .5); ball(g, B, .2, .09, .06, s * .44, 1.86, .75); for (const z of [.35, -.95]) { cyl(g, B, .14, .11, .9, s * .34, .45, z); cyl(g, '#3a2a20', .12, .12, .12, s * .34, .06, z); } } eyes(g, .2, 1.86, 1.16, .06);
  g = items[3]; box(g, '#3f78c9', 1.9, 1.5, 4, 0, 1.2, -.6); box(g, '#f4f6f8', 1.94, .3, 4.04, 0, .75, -.6); box(g, '#1e2b38', 1.7, .62, .06, 0, 1.6, 1.41); for (const s of [-1, 1]) { box(g, '#1e2b38', .04, .52, 3.2, s * .96, 1.6, -.7); cyl(g, '#fff6cf', .17, .17, .08, s * .66, .85, 1.44, Math.PI / 2); } box(g, '#fff', .5, .16, .05, 0, .6, 1.45); wheels(g, [-.85, .85], [.7, -1.9], .36, .36);
  g = items[4]; const E = '#8b93a0'; ball(g, E, 1.3, 1.25, 1.8, 0, 2.2, -1); ball(g, E, .85, .9, .8, 0, 3, 1); for (const s of [-1, 1]) { ball(g, '#9aa2af', .75, .85, .12, s * 1.25, 3.05, .7, 0, s * .35); ball(g, '#d5a8a8', .52, .62, .1, s * 1.25, 3, .78, 0, s * .35); for (const z of [0, -2.1]) cyl(g, E, .42, .4, 1.5, s * .7, .75, z); limb(g, '#f6efdc', [s * .4, 2.5, 1.5], [s * .5, 2.1, 2.3], .11, .05); } eyes(g, .42, 3.25, 1.66, .1); limb(g, E, [0, 2.8, 1.6], [0, 1.7, 2.1], .3, .22); limb(g, E, [0, 1.7, 2.1], [0, 1.1, 2.5], .22, .16);
  g = items[5]; box(g, '#eb5f3b', 2.4, 2.1, 1.7, 0, 1.9, 1.6); box(g, '#1e2b38', 2.1, .8, .06, 0, 2.3, 2.47); box(g, '#3a4048', 2.2, .4, 7, 0, .85, -1.4); { const d = cyl(g, '#f2f0ea', .75, 1.35, 3, 0, 2.7, -1.9, 1.35); d.add(new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.2, .5, 20), mat('#3f9b6c'))); cyl(g, '#f2f0ea', 1.35, .8, 1, 0, 2.3, -3.8 + 4.2, 1.35); } for (const s of [-1, 1]) cyl(g, '#fff6cf', .2, .2, .08, s * .85, 1.2, 2.48, Math.PI / 2); wheels(g, [-1, 1], [1.5, -2.6, -3.8], .55, .55);
  g = items[6]; const P = '#4e6275'; ball(g, P, 1.7, 1.75, 4.6, 0, 1.9, -2); ball(g, P, 1.55, 1.6, 1.9, 0, 2.1, 1.2); ball(g, '#a7b7c3', 1.2, .7, 3.6, 0, .9, -1.2); box(g, '#e8e6e0', .5, .12, 2, 0, .6, 1.6); eyes(g, 1.15, 1.8, 2.2, .16); for (const s of [-1, 1]) { ball(g, P, 1.3, .14, .6, s * 2.2, 1, -.6, 0, 0, -s * .4); ball(g, P, 1.3, .16, .7, s * 1, 2.9, -7, 0, s * .5); } limb(g, P, [0, 2, -5], [0, 2.9, -7], .8, .3);
  g = items[7]; cyl(g, '#f5f7f9', 1.5, 1.5, 15, 0, 2, -6, Math.PI / 2); ball(g, '#f5f7f9', 1.5, 1.5, 2.6, 0, 2, 1.5); box(g, '#1e2b38', 1.7, .4, .5, 0, 2.7, 3, -.5); for (const s of [-1, 1]) { const w = box(g, '#dfe5ea', 11, .25, 2.6, s * 6.4, 1.5, -6.5, 0, s * .35, s * .08); w.castShadow = true; cyl(g, '#2d8f88', .75, .65, 2.2, s * 4.5, .8, -4.6, Math.PI / 2); box(g, '#2d8f88', .04, .25, 14, s * 1.5, 2.1, -6.2); box(g, '#dfe5ea', 4, .2, 1.5, s * 2.2, 2.6, -13, 0, s * .3); } box(g, '#2d8f88', .25, 4, 2.2, 0, 4.9, -12.9, -.35);
  g = items[8]; let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647; for (const [x, z, r, h] of [[0, -14, 15, 20], [-11, -12, 9, 12], [11, -13, 10, 14], [3, -5, 7, 7]]) { add(g, new THREE.ConeGeometry(r, h, 11), '#5b8a42', x, h / 2 + 3, z); add(g, new THREE.ConeGeometry(r, h * .55, 11), '#6e5942', x, 3 - h * .275, z, Math.PI); for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, k = .2 + rnd() * .75; add(g, new THREE.ConeGeometry(.75, 2.2, 7), i % 4 ? '#3c6e33' : '#d97a35', x + Math.cos(a) * r * k, 3 + h * (1 - k) + .8, z + Math.sin(a) * r * k); } } box(g, '#c04a3a', 2, .2, 2, 3, 11.9, -5, 0, .4); for (const a of [-.7, .7]) for (const b of [-.7, .7]) cyl(g, '#c04a3a', .09, .09, 1.5, 3 + a, 11.1, -5 + b); add(g, new THREE.ConeGeometry(1.8, .9, 6), '#39485a', 3, 12.4, -5); }
const scales = [1, 1.05, 1, .95, .9, .95, 1, 1, .8]; items.forEach((g, i) => g.scale.setScalar(scales[i]));

/* ---------- 1인칭 몸 ---------- */
const body = new THREE.Group(); scene.add(body);
const SUIT = '#e8703a', PANTS = '#2c3d5c', legs = [], arms = [];
for (const s of [-1, 1]) {
  const L = new THREE.Group(); L.position.set(s * .15, -.72, .02); body.add(L); limb(L, PANTS, [0, 0, 0], [s * .13, .03, -.5], .098, .078);
  const K = new THREE.Group(); K.position.set(s * .13, .03, -.5); L.add(K); limb(K, PANTS, [0, 0, 0], [0, -.46, 0], .076, .06); box(K, '#fff', .012, .4, .04, s * .07, -.22, 0);
  ball(K, '#f7f7f4', .075, .065, .16, 0, -.53, -.07); box(K, '#2f9c95', .1, .03, .27, 0, -.585, -.07); legs.push([L, K, s]);
  const A = new THREE.Group(); A.position.set(s * .25, -.3, 0); body.add(A); limb(A, SUIT, [0, 0, 0], [0, 0, -.5], .062, .046); cyl(A, '#fff', .06, .06, .05, 0, 0, -.5, Math.PI / 2);
  ball(A, '#eebd97', .05, .035, .07, 0, 0, -.58); for (let i = 0; i < 4; i++) limb(A, '#eebd97', [(i - 1.5) * .024, 0, -.62], [(i - 1.5) * .032, -.008, -.7], .012, .011); limb(A, '#eebd97', [-s * .04, 0, -.56], [-s * .085, 0, -.62], .014, .012); arms.push([A, s]);
}
ball(body, SUIT, .2, .34, .13, 0, -.5, .15); ball(body, PANTS, .2, .11, .13, 0, -.76, .1);

/* ---------- 구름 ---------- */
const cloudTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d'); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26), x = 128 + Math.cos(a) * r * 78, y = 84 + Math.sin(a) * r * 24, s = 44 - r * 16, q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, 'rgba(255,255,255,.34)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 256, 160); } return new THREE.CanvasTexture(c); })();
const clouds = new THREE.Group(); scene.add(clouds);
for (let i = 0; i < 46; i++) { const a = i * 2.39996, hi = i % 2, r = (hi ? 9000 : 2600) * Math.sqrt((i + 3) / 46), m = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, opacity: .85, depthWrite: false })); m.position.set(Math.cos(a) * r, (hi ? 2900 : 1350) + (i * 37 % 11) * 45, Math.sin(a) * r); const s = (hi ? 2100 : 700) * (1 + (i % 5) * .16); m.scale.set(s, s * .6, 1); clouds.add(m); }

/* ---------- 시간표 ---------- */
const stepAt = t => { let k = -1; for (let i = 0; i < STEPS.length; i++) if (t >= STEPS[i].t0) k = i; return k; };
const altOf = (i, u) => { const top = STEPS[i][2], p = 1 + Math.log10(top + 1) * .42; return top * Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), p); };
let hud = {};
/* ---------- 비행: 동네 위를 직접 날며 풍선을 터뜨린다 ---------- */
const air = new THREE.Group(); air.visible = false; scene.add(air);
const BN = 14, balloons = Array.from({ length: BN }, (_, i) => { const g = new THREE.Group(), c = ['#ef4b3a', '#ffd23e', '#2f9c95', '#3f78c9', '#f58ab0'][i % 5]; ball(g, c, 4, 4.8, 4, 0, 0, 0); add(g, new THREE.ConeGeometry(.8, 1.2, 12), c, 0, -5.1, 0); cyl(g, '#f4f1e8', .06, .06, 7, 0, -9, 0); ball(g, '#fff', .7, 1, .3, -1.5, 1.9, 3.3); air.add(g); return g; });
const bits = Array.from({ length: 26 }, (_, i) => { const m = box(air, ['#ef4b3a', '#ffd23e', '#2f9c95', '#3f78c9', '#fff'][i % 5], .7, .5, .1, 0, 0, 0); m.visible = false; m.castShadow = false; return m; });
let fl = null, stick = { x: 0, y: 0 }, boost = false, best = 0; try { best = +localStorage.getItem('bestBalloons') || 0; } catch { }
const flying = () => mode === 'fly' && time >= PAN;
function startFly() {
  fl = { x: 0, z: 0, h: Math.max(lookH + 10, 38), hd: baseYaw, p: 0, turn: 0, v: 30, n: 0, tg: 0, up: 0, near: 0, popT: 9, say: '풍선을 터뜨리세요!', sayT: 2.5, frame: 0, done: false, list: balloons };
  let a = baseYaw; balloons.forEach((b, i) => { a += (i % 2 ? 1 : -1) * (.5 + Math.random() * .9); const r = 110 + i * 34 + Math.random() * 40; b.userData = { x: Math.sin(i ? a : baseYaw) * r, z: -Math.cos(i ? a : baseYaw) * r, up: i ? 30 + Math.random() * 38 : fl.h, g: 0, on: true }; b.visible = true; }); bits.forEach(m => m.visible = false); stick = { x: 0, y: 0 };
}
const relGround = (x, z) => { if (!realOn) return 0; const h = real.S.globe.getHeight(real.C.Cartographic.fromDegrees(real.lon + x / (D2R * R * Math.cos(real.lat * D2R)), real.lat - z / (D2R * R))); return Number.isFinite(h) ? h - real.g : null; };
function stepFly(dt) {
  if (!fl) startFly(); const left = PAN + FLY - time; if (left <= 0) { if (!fl.done) { fl.done = true; fl.rec = fl.n > best; if (fl.rec) { best = fl.n; try { localStorage.setItem('bestBalloons', best); } catch { } } tone(520, 1040, .5, .25, 'triangle'); } dt *= .25; }
  const sx = clamp(stick.x + held, -1, 1), sy = clamp(stick.y + heldP, -1, 1), e = 1 - Math.exp(-dt * 5); fl.turn = lerp(fl.turn, sx, e); fl.p = lerp(fl.p, sy * .55, e); fl.v = lerp(fl.v, boost ? 72 : 32, 1 - Math.exp(-dt * 2.5)); fl.hd += fl.turn * dt * 1.25;
  fl.x += Math.sin(fl.hd) * fl.v * dt; fl.z -= Math.cos(fl.hd) * fl.v * dt; fl.h += Math.sin(fl.p) * fl.v * 1.1 * dt;
  // 앞에 건물이 가까우면 지붕 위로 솟구친다
  if (realOn && ++fl.frame % 5 === 0) { let d = 999; try { const S = real.S, p = S.pickPosition(new real.C.Cartesian2(S.canvas.clientWidth / 2, S.canvas.clientHeight * .5)); if (p) d = real.C.Cartesian3.distance(p, S.camera.positionWC); } catch { } if (d < fl.v * 1.15 + 8) { if (fl.near <= 0 && d < 40) { fl.say = '아슬아슬!'; fl.sayT = 1; } fl.near = .55; } const g = relGround(fl.x, fl.z); if (g !== null) fl.tg = g; for (const b of balloons) { const u = b.userData; if (u.on && fl.frame % 50 === 0) { const q = relGround(u.x, u.z); if (q !== null) u.g = q; } } }
  fl.near -= dt; fl.up = lerp(fl.up, fl.near > 0 ? 34 : 0, 1 - Math.exp(-dt * 6)); fl.h = clamp(fl.h + fl.up * dt, fl.tg + 14, fl.tg + 420);
  fl.sayT -= dt; fl.popT += dt;
  for (const b of balloons) { const u = b.userData; if (!u.on || fl.done) continue; const y = u.g + u.up; if (Math.hypot(u.x - fl.x, (y - fl.h) * .65, u.z - fl.z) < 19) { u.on = false; b.visible = false; fl.n++; fl.popT = 0; fl.pop = [u.x, y, u.z]; fl.say = fl.n === BN ? '전부 터뜨렸다!' : ['팡!', '좋았어!', '나이스!', '하나 더!'][fl.n % 4]; fl.sayT = .9; tone(900, 180, .12, .5, 'square'); tone(660 + fl.n * 40, 1320, .25, .2, 'triangle'); try { navigator.vibrate?.(25); } catch { } if (fl.n === BN) time = Math.max(time, PAN + FLY); } }
}
function poseFly(t) {
  if (!fl) startFly(); rig.visible = tramp.visible = yard.visible = clouds.visible = false; items.forEach(g => g.visible = false); body.visible = air.visible = true; bld.visible = true; panAng = 0;
  cam.position.set(fl.x, fl.h, fl.z); cam.rotation.set(clamp(fl.p * .8 - .12 + lookPitch * 0, -1.2, 1), -fl.hd, -fl.turn * .32); world.rotation.y = 0;
  sky.position.copy(cam.position); stars.position.copy(cam.position); stars.material.color.setScalar(0); sky.material.uniforms.sp.value = 0; sky.material.uniforms.dip.value = Math.acos(R / (R + Math.max(fl.h, 1))); haze.value = 16000; hazeCol.value.setRGB(dusk ? .97 : .78, dusk ? .70 : .88, dusk ? .56 : .96);
  body.position.copy(cam.position); body.rotation.set(cam.rotation.x * .9 + .12, -fl.hd, cam.rotation.z); for (const [L] of legs) L.rotation.x = -1.5; for (const [A, s] of arms) A.rotation.set(.1 + Math.sin(t * 3 + s) * .03 + (boost ? .05 : 0), s * .2 - fl.turn * .12, 0);
  for (const b of balloons) { const u = b.userData; b.position.set(u.x, u.g + u.up + Math.sin(t * 1.5 + u.x) * 1.2, u.z); b.rotation.y = -fl.hd; }
  bits.forEach((m, i) => { m.visible = fl.popT < .9; if (!m.visible) return; const a = i * 2.4, q = fl.popT; m.position.set(fl.pop[0] + Math.cos(a) * q * (6 + i % 5 * 3) + Math.sin(fl.hd) * q * fl.v, fl.pop[1] + Math.sin(i * 1.7) * q * 12 - q * q * 9, fl.pop[2] + Math.sin(a) * q * (6 + i % 4 * 3) - Math.cos(fl.hd) * q * fl.v); m.rotation.set(t * 7 + i, t * 5, i); });
  hud = { k: 0, h: fl.h - fl.tg, cap: '', white: 0, lt: 0, t, u: 0 };
}
function drawFly() {
  const left = Math.max(0, PAN + FLY - time);
  if (boost && !fl.done) { cx.strokeStyle = 'rgba(255,255,255,.4)'; cx.lineWidth = 2.5; cx.beginPath(); for (let i = 0; i < 26; i++) { const a = i * 2.4 + Math.floor(time * 24) * 1.7, r = 400 + i * 97 % 240; cx.moveTo(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r * 1.35); cx.lineTo(W / 2 + Math.cos(a) * (r + 130), H / 2 + Math.sin(a) * (r + 130) * 1.35); } cx.stroke(); }
  if (fl.done) { txt(`풍선 ${fl.n}개!`, W / 2, H * .36, 110, '#ffe14a'); txt(fl.rec ? '새 기록이에요' : `최고 기록 ${best}개`, W / 2, H * .36 + 78, 46, '#fff'); return; }
  txt(`${fl.n} / ${BN}`, W / 2, 150, 84, '#ffe14a'); txt(`${Math.ceil(left)}초`, W / 2, 212, 42, left < 10 ? '#ff6b57' : '#fff'); if (fl.sayT > 0) txt(fl.say, W / 2, H * .36, 64, '#fff');
  let nb = null, nd = 1e9; for (const b of balloons) { const u = b.userData, d = Math.hypot(u.x - fl.x, u.z - fl.z); if (u.on && d < nd) { nd = d; nb = u; } } if (!nb) return;
  let a = Math.atan2(nb.x - fl.x, -(nb.z - fl.z)) - fl.hd; a = Math.atan2(Math.sin(a), Math.cos(a)); cx.save(); cx.translate(W / 2, 290); cx.rotate(a); cx.beginPath(); cx.moveTo(0, -34); cx.lineTo(24, 24); cx.lineTo(0, 10); cx.lineTo(-24, 24); cx.closePath(); cx.lineJoin = 'round'; cx.lineWidth = 9; cx.strokeStyle = 'rgba(15,20,30,.85)'; cx.stroke(); cx.fillStyle = '#fff'; cx.fill(); cx.restore(); const dy = nb.g + nb.up - fl.h; txt(Math.round(nd) + 'm' + (dy > 16 ? '  위로' : dy < -16 ? '  아래로' : ''), W / 2, 362, 30, '#fff');
}
// 올라가며 넘어서는 것들
const MARKS = [[45, '15층 아파트'], [237, '남산서울타워'], [555, '롯데월드타워'], [1947, '한라산'], [8849, '에베레스트'], [100000, '우주의 시작']];
function pose(t) { if (mode === 'fly' && t >= PAN) return poseFly(t); air.visible = false; poseRide(t); }
function poseRide(t) {
  const k = stepAt(t); let h = 0, u = 0, tilt = TILT, pitch = -.12, shake = 0, white = 0, fly = 0, sag = .12; const J = mode === 'jump'; rig.visible = !J; tramp.visible = J; if (J) pitch = -.35; const lt = k < 0 ? 0 : t - STEPS[k].t0;
  items.forEach(g => g.visible = false); let cap = '';
  if (k >= 0) {
    const S = STEPS[k], F = S[3], g = items[k], big = k / 8;
    if (J) {
      const s = lt - DROP; if (s < 0) { sag = .12 + Math.sin(ss(0, 1, lt / DROP) * Math.PI * .75) * (.2 + big * .3); pitch = lerp(-.35, -.75, ss(0, DROP, lt)); }
      else if (s < F) { u = s / F; h = altOf(k, u); fly = ss(0, .25, s) * (1 - ss(F - .2, F, s)); sag = .3 * Math.exp(-s * 9) * Math.cos(s * 30); const glance = k > 3 ? .55 * ss(.34, .45, u) * (1 - ss(.57, .67, u)) : .25 * Math.sin(Math.PI * u); pitch = lerp(-.75, -1.2 + glance, ss(0, .4, s)); pitch = lerp(pitch, -.8, ss(F - .3, F, s)); shake = Math.exp(-s * 5) * (.02 + big * .05); cap = s > .4 && u < .48 ? S[4] : u > .55 && u < .93 ? S[5] : ''; }
      else { const q = s - F; sag = .12 + Math.exp(-q * 7) * (.2 + big * .35); pitch = lerp(-.8, -.35, ss(0, LAND, q)); shake = Math.exp(-q * 6) * (.03 + big * .06); white = k > 3 ? Math.exp(-q * 9) * .5 : 0; if (k === STEPS.length - 1 && q > .5) cap = '…한 번 더?'; }
    }
    else if (lt < DROP) { const q = lt / DROP, e = q * q; g.visible = true; g.position.set(0, 1.35 + (1 - e) * (9 + k * 2.6), PIV - LEN); pitch = lerp(.42 + big * .25, -.06, ss(.72, 1, q)); if (q < .16) pitch = lerp(-.12, pitch, ss(0, .16, q)); }
    else if (lt < DROP + F) {
      const s = lt - DROP; u = s / F; h = altOf(k, u); fly = ss(0, .25, s) * (1 - ss(F - .25, F, s)); tilt = lerp(TILT, -TILT, ss(0, .07, s)); shake = Math.exp(-s * 5) * (.03 + big * .07);
      if (u < .62 && h < 400) { g.visible = true; g.position.set(0, .78 - .53 + .12, PIV - LEN); }
      const down = k === 0 ? -.5 : k === 1 ? -.95 : -1.13, glance = k > 3 ? .5 * ss(.36, .46, u) * (1 - ss(.56, .66, u)) : 0;
      pitch = lerp(-.06, down + glance, ss(0, .45, s)); pitch = lerp(pitch, -.3, ss(F - .35, F, s)); white = k > 1 ? Math.exp(-s * 9) * .55 : 0;
      cap = s > .35 && u < .47 ? S[4] : u > .55 && u < .93 ? S[5] : '';
    } else { const s = lt - DROP - F; tilt = lerp(-TILT, TILT, ss(0, .08, s)); shake = Math.exp(-s * 6) * (.03 + big * .06); pitch = lerp(-.3, -.12, ss(0, .5, s)); white = k > 1 ? Math.exp(-s * 7) * .7 : 0; if (k === STEPS.length - 1) cap = s > .4 ? '…한 번 더?' : ''; }
  }
  see.rotation.x = tilt; const seat = .78 - Math.sin(tilt) * LEN + .15, seatZ = PIV + Math.cos(tilt) * LEN;
  if (J) setNet(sag); if (!J && k >= 0 && lt >= DROP && items[k].visible) items[k].position.y = .78 + Math.sin(tilt) * LEN + .13;
  const wob = fly * Math.min(1, k / 3 + .2), y = J ? TY + 1.78 - sag + h : seat + .82 + h;
  cam.position.set(Math.sin(t * 47) * shake, y + Math.sin(t * 61) * shake, (J ? 0 : seatZ + .1)); cam.rotation.set(pitch + Math.sin(t * 1.9) * .03 * wob, Math.sin(t * .9) * .16 * wob, Math.sin(t * 1.3) * .11 * wob);
  body.position.copy(cam.position); body.rotation.set(fly * .1, cam.rotation.y * .6, cam.rotation.z * .5);
  for (const [L, K, s] of legs) { L.rotation.x = fly * (.16 + Math.sin(t * 5 + s * 1.6) * .2); K.rotation.x = .1 + fly * (.55 + Math.sin(t * 6 + s * 1.3) * .35); L.rotation.y = -s * fly * .22; if (J) { const b = lerp(-1.42 + sag * .5, -1.0 + Math.sin(t * 4 + s * 1.5) * .2, fly); L.rotation.x = b; K.rotation.x = lerp(1.42 - sag, .3 + Math.sin(t * 5 + s) * .25, fly); } }
  for (const [A, s] of arms) { if (J) { A.rotation.set(-.42 - fly * .18 + Math.sin(t * 8 + s) * .28 * wob, -s * (.08 + Math.sin(t * 7 + s * 2) * .12 * wob), 0); continue; } A.rotation.set(lerp(-.03, -.55 + Math.sin(t * 9 + s) * .28 * wob, fly), lerp(s * .09, -s * (.12 + Math.sin(t * 7 + s * 2) * .12), fly), 0); }
  sky.position.copy(cam.position); stars.position.copy(cam.position); const sp = ss(9000, 42000, h); sky.material.uniforms.sp.value = sp; sky.material.uniforms.dip.value = Math.acos(R / (R + Math.max(h, 1))); stars.material.color.setScalar(ss(16000, 60000, h));
  haze.value = 16000 + h * 9; hazeCol.value.setRGB(lerp(dusk ? .97 : .78, .42, sp), lerp(dusk ? .70 : .88, .64, sp), lerp(dusk ? .56 : .96, .95, sp));
  bld.visible = h < 6000; yard.visible = h < 1500;
  clouds.visible = h > 15 && h < 120000; for (const c of clouds.children) c.material.opacity = .85 * ss(250, 1100, c.position.distanceTo(cam.position)) * (1 - ss(40000, 110000, h));
  const look = t < PAN, q = clamp(t / PAN, 0, 1); panAng = look && !manual ? Math.PI * 2 * (q * q * (3 - 2 * q) * .6 + q * .4) : 0; body.visible = !look; if (look) { rig.visible = tramp.visible = yard.visible = false; cam.position.set(0, lookH, 0); cam.rotation.set(lookTilt, 0, 0); sky.position.copy(cam.position); stars.position.copy(cam.position); }
  cam.rotation.x = clamp(cam.rotation.x + lookPitch, -1.5, 1.5); world.rotation.y = baseYaw + panAng;
  hud = { k, h, cap, white, lt, t, u };
}

/* ---------- 화면 글자 ---------- */
const out = $('out'), cx = out.getContext('2d'), FONT = '"Pretendard","Noto Sans KR","Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
out.width = W * Q; out.height = H * Q; cx.scale(Q, Q); cx.imageSmoothingQuality = 'high';
const cur = { name: '', title: '', real: true };
const txt = (s, x, y, size, fill, max = W - 70) => { cx.font = `900 ${size}px ${FONT}`; const w = cx.measureText(s).width; if (w > max) cx.font = `900 ${size * max / w}px ${FONT}`; cx.textAlign = 'center'; cx.lineJoin = 'round'; cx.lineWidth = size * .2; cx.strokeStyle = 'rgba(15,20,30,.9)'; cx.strokeText(s, x, y); cx.fillStyle = fill; cx.fillText(s, x, y); };
const fmt = h => h < 10 ? h.toFixed(1) : Math.round(h).toLocaleString('ko-KR');
const wrap = s => { if (s.length < 15) return [s]; const w = s.split(' '); let a = '', i = 0; while (i < w.length && (a + w[i]).length <= s.length / 2 + 1) a += (a ? ' ' : '') + w[i++]; return a && i < w.length ? [a, w.slice(i).join(' ')] : [s]; };
function draw() {
  for (const o of [sky, sea, world]) o.visible = !realOn;
  const fly = mode === 'fly' && hud.t >= PAN;
  if (realOn) { stars.visible = false; clouds.visible &&= hud.h > 700; if (fly) { const { C, S } = real; S.camera.setView({ destination: C.Cartesian3.fromDegrees(real.lon + fl.x / (D2R * R * Math.cos(real.lat * D2R)), real.lat - fl.z / (D2R * R), real.g + fl.h), orientation: { heading: fl.hd, pitch: cam.rotation.x, roll: -cam.rotation.z } }); } else lookReal(cam.position.y, cam.rotation.x, baseYaw + panAng - cam.rotation.y, -cam.rotation.z); renderReal(); cx.drawImage(real.S.canvas, 0, 0, W, H);
    if (dusk) { cx.globalCompositeOperation = 'multiply'; cx.fillStyle = '#ffc59a'; cx.fillRect(0, 0, W, H); cx.globalCompositeOperation = 'source-over'; } } else stars.visible = true;
  if (!realOn || hud.t >= PAN) { gl.shadowMap.autoUpdate = hud.h < 60; gl.render(scene, cam); cx.drawImage(gl.domElement, 0, 0, W, H); } const { k, h, cap, white, lt, t } = hud;
  if (white > .01) { cx.fillStyle = `rgba(255,255,255,${white})`; cx.fillRect(0, 0, W, H); }
  const v = !fly && lt > DROP && hud.u > 0 && hud.u < 1 ? Math.abs(Math.cos(Math.PI * hud.u)) * ss(25, 250, h) * (1 - ss(40000, 120000, h)) : 0;
  if (v > .3) { cx.strokeStyle = `rgba(255,255,255,${(v - .3) * .75})`; cx.lineWidth = 2.5; cx.beginPath(); for (let i = 0; i < 34; i++) { const a = i * 2.39996 + Math.floor(t * 24) * 1.7, r = 430 + (i * 97 + Math.floor(t * 24) * 53) % 260, l = 90 + i % 5 * 45; cx.moveTo(W / 2 + Math.cos(a) * r, H * .5 + Math.sin(a) * r * 1.35); cx.lineTo(W / 2 + Math.cos(a) * (r + l), H * .5 + Math.sin(a) * (r + l) * 1.35); } cx.stroke(); }
  const intro = STEPS[0].t0 + DROP; if (fly) drawFly(); else if (t < intro) wrap(cur.title).forEach((s, i) => txt(s, W / 2, 210 + i * 78, 62, i ? '#ffe14a' : '#fff'));
  else {
    txt(fmt(h) + ' m', W / 2, 205, h > 500 ? 100 : 84, h > 500 ? '#ff6b57' : '#fff'); const S = STEPS[k], s = mode === 'jump' ? `이번 점프  ${S[2].toLocaleString('ko-KR')}m` : `${S[0]}  ${S[1] ? S[1].toLocaleString('ko-KR') : '???'}kg`; cx.font = `800 31px ${FONT}`; const w = cx.measureText(s).width + 44;
    cx.fillStyle = 'rgba(255,255,255,.95)'; cx.beginPath(); cx.roundRect(W / 2 - w / 2, 236, w, 54, 27); cx.fill(); cx.fillStyle = '#16202c'; cx.fillText(s, W / 2, 274);
    if (k && lt < (mode === 'jump' ? .9 : DROP)) { const z = 1 + Math.exp(-lt * 9) * .8; txt('×3', W - 130, 420, 104 * z, '#ffe14a'); }
  }
  if (!fly && k >= 0 && hud.u > 0 && hud.u < .5) { const m = MARKS.findLast(m => h >= m[0]); if (m && h < m[0] * 2.6) { const s = `${m[1]}보다 높아요`; cx.font = `800 30px ${FONT}`; const w = cx.measureText(s).width + 40; cx.fillStyle = '#ffe14a'; cx.beginPath(); cx.roundRect(W / 2 - w / 2, 306, w, 50, 25); cx.fill(); cx.fillStyle = '#1b2422'; cx.textAlign = 'center'; cx.fillText(s, W / 2, 342); } }
  if (cap) txt(cap, W / 2, H * .6875, 46, '#fff');
  cx.textAlign = 'left'; cx.strokeStyle = 'rgba(15,20,30,.75)'; cx.fillStyle = '#fff';
  cx.font = `500 17px ${FONT}`; cx.lineWidth = 4; const cr = realOn ? '실사 3D 지도 © 국토교통부 브이월드' : cur.real ? '위성사진 © Esri, Maxar, Earthstar Geographics' + (cur.osm ? '  ·  건물 © OpenStreetMap' : '') : '위성사진을 불러오지 못한 화면'; cx.strokeText(cr, 28, H - 30); cx.fillText(cr, 28, H - 30);
}

/* ---------- 소리 ---------- */
let ac, mix, wind, recDst, snd = true;
function audio() {
  if (ac) return ac.resume(); ac = new (window.AudioContext || window.webkitAudioContext)(); mix = ac.createGain(); recDst = ac.createMediaStreamDestination(); mix.connect(ac.destination); mix.connect(recDst);
  const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = ac.createBufferSource(); n.buffer = b; n.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = .6; const g = ac.createGain(); g.gain.value = 0; n.connect(f).connect(g).connect(mix); n.start(); wind = { f, g, b };
}
const tone = (a, b, d, v, type = 'sine') => { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), n = ac.currentTime; o.type = type; o.frequency.setValueAtTime(a, n); o.frequency.exponentialRampToValueAtTime(b, n + d); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.001, n + d); o.connect(g).connect(mix); o.start(); o.stop(n + d); };
function sounds(a, b) {
  if (!ac) return; if (mode === 'fly') { const n = ac.currentTime; wind.g.gain.setTargetAtTime(b < PAN ? 0 : fl?.done ? .05 : .1 + (fl?.v || 30) / 400, n, .1); wind.f.frequency.setTargetAtTime(350 + (fl?.v || 30) * 9, n, .1); mix.gain.value = snd ? 1 : 0; return; } const hit = x => a < x && b >= x; STEPS.forEach((s, i) => { if (mode !== 'jump' && hit(s.t0)) tone(900, 220, DROP, .07); if (hit(s.t0 + DROP)) { tone(150 - i * 9, 32, .5 + i * .07, .8); tone(260, 900 + i * 110, .45, .12, 'triangle'); } if (hit(s.t0 + DROP + s[3])) tone(110, 35, .4, .7); });
  const { h, u, lt, k } = hud, sp = k >= 0 && lt > DROP && u > 0 && u < 1 ? Math.abs(Math.cos(Math.PI * u)) : 0, n = ac.currentTime; wind.g.gain.setTargetAtTime(sp * .32 * Math.min(1, k / 4 + .1) * (1 - ss(30000, 110000, h)), n, .06); wind.f.frequency.setTargetAtTime(350 + sp * 900, n, .08); mix.gain.value = snd ? 1 : 0;
}

/* ---------- 재생과 녹화 ---------- */
let time = 0, playing = false, last = 0, rec = null, url = '';
const show = v => { $('pick').hidden = v !== 'pick'; $('play').hidden = v !== 'play'; };
let tuned = 0;
// 기기가 여유 있으면 건물을 조금씩 선명하게, 버거우면 해상도를 낮춰 끊기지 않게 한다
let trimmed = 0;
function tune(n) {
  if (phone && n - trimmed > 4000) { trimmed = n; try { real.T?.trimLoadedTiles(); } catch { } }
  if (n - tuned < 900) return; tuned = n; const T = real.T, G = real.S.globe;
  if (slow > 45) { if (real.v.resolutionScale > .6) real.v.resolutionScale = Math.max(.6, real.v.resolutionScale - .13); else if (T && T.maximumScreenSpaceError < 30) { T.maximumScreenSpaceError += 2; G.maximumScreenSpaceError = Math.min(3, G.maximumScreenSpaceError + .25); } }
  else if (slow < 30) { if (real.v.resolutionScale < 1 && slow < 24) real.v.resolutionScale = Math.min(1, real.v.resolutionScale + .1); if (T && T.maximumScreenSpaceError > fineB) T.maximumScreenSpaceError -= 2; G.maximumScreenSpaceError = Math.max(fineG, G.maximumScreenSpaceError - .25); }
}
let slow = 30, prevN = 0, place = null, held = 0, heldP = 0, drag = null, dirty = false;
// 보는 방향 바꾸기: 둘러보는 중에 손대면 자동 회전을 멈추고 그 자리에서 직접 본다
function turn(yaw, pitch) { if (flying()) return; if (time < PAN && !manual && !rec) { baseYaw += panAng; manual = true; ui(); } baseYaw += yaw; lookPitch = clamp(lookPitch + pitch, -1.4, 1.9); dirty = true; }
$('depart').onclick = () => { audio(); if (!manual) baseYaw += panAng; manual = false; lookPitch = 0; time = PAN; fl = null; playing = true; if (place) { fitYard(place[0], place[1], baseYaw); if (realOn) for (const T of trees) T.visible = false; } ui(); };
out.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; out.setPointerCapture(e.pointerId); };
out.onpointermove = e => { if (!drag || e.pointerId !== drag.id) return; const k = 1.5 / out.clientWidth, dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.on && Math.hypot(dx, dy) < 5) return; drag.on = true; if (flying()) { const m = out.clientWidth * .28; stick = { x: clamp(dx / m, -1, 1), y: clamp(-dy / m, -1, 1) }; return; } turn(-dx * k, dy * k); drag.x = e.clientX; drag.y = e.clientY; };
out.onpointerup = out.onpointercancel = () => { drag = null; stick = { x: 0, y: 0 }; };
{ const b = $('boost'); b.onpointerdown = e => { b.setPointerCapture(e.pointerId); boost = true; }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => boost = false; b.oncontextmenu = e => e.preventDefault(); addEventListener('keydown', e => { if (e.key === ' ' && flying() && !$('play').hidden) { boost = true; e.preventDefault(); } }); addEventListener('keyup', e => { if (e.key === ' ') boost = false; }); }
for (const [id, d] of [['left', -1], ['right', 1]]) { const b = $(id); b.onpointerdown = e => { b.setPointerCapture(e.pointerId); held = d; }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => held = 0; b.onclick = e => { if (!e.detail) turn(d * .35, 0); }; b.oncontextmenu = e => e.preventDefault(); }
addEventListener('keydown', e => { if ($('play').hidden || e.target.id === 'seek') return; const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (k) { [held, heldP] = k; e.preventDefault(); } });
addEventListener('keyup', e => { if (e.key.startsWith('Arrow')) held = heldP = 0; }); addEventListener('blur', () => held = heldP = 0);
function tick(n) {
  requestAnimationFrame(tick); const dt = Math.min(.05, (n - last) / 1000); last = n; if ($('play').hidden) return;
  if (held || heldP) turn(held * dt * 1.3, heldP * dt); else if (!drag && time >= PAN && playing && Math.abs(lookPitch) > .001) lookPitch *= Math.exp(-dt * .45);
  if (manual) { pose(time); draw(); return; } if (!playing) { if (dirty || realOn) { dirty = false; pose(time); draw(); } return; }
  if (n - prevN < 400) slow = lerp(slow, n - prevN, .08); prevN = n; // 긴 공백은 다른 앱에 다녀온 것이라 세지 않는다
  if (realOn) tune(n);
  const a = time; time = Math.min(TOTAL, time + dt); if (a < PAN && time >= PAN) { fl = null; ui(); } if (flying()) stepFly(dt); pose(time); sounds(a, time); draw(); $('seek').value = time;
  if (mode === 'fly' && time >= PAN + FLY && !$('boost').hidden) ui(); if (time >= TOTAL) { playing = false; if (ac) wind.g.gain.value = 0; if (rec) { const r = rec; setTimeout(() => r.state !== 'inactive' && r.stop(), 200); } ui(); }
}
// 크게 보기: 화면 비율에 맞춰 그림을 위아래로 늘려 꽉 채운다
let big = false;
function fit() {
  const a = innerHeight / innerWidth, h = big && a > 1.5 ? Math.round(clamp(W * a, 1280, 1680) / 2) * 2 : 1280; if (h === H) return; H = h;
  out.width = W * Q; out.height = H * Q; cx.setTransform(Q, 0, 0, Q, 0, 0); cx.imageSmoothingQuality = 'high'; gl.setSize(W * Q, H * Q, false); cam.fov = 2 * Math.atan(Math.tan(39 * D2R) * H / 1280) / D2R; cam.aspect = W / H; cam.updateProjectionMatrix();
  if (real?.S) { real.f.style.height = H * Q + 'px'; real.S.camera.frustum.fov = cam.fov * D2R; try { real.v.resize(); } catch { } } $('play').style.setProperty('--ar', `${W}/${H}`); if (!$('play').hidden) { pose(time); draw(); }
}
function setBig(v) { if (v && rec) return; big = v; $('play').classList.toggle('big', v); $('big').setAttribute('aria-label', v ? '작게 보기' : '크게 보기'); $('big').setAttribute('aria-pressed', v); fit(); }
$('big').onclick = () => { const v = !big; setBig(v); const el = $('play'); if (v) (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => { }); else if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); };
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && big) setBig(false); else fit(); });
addEventListener('resize', () => { if (big) fit(); }); addEventListener('keydown', e => { if (e.key === 'Escape' && big) setBig(false); });
$('pp2').onclick = () => $('pp').onclick();
const ui = () => { const f = mode === 'fly'; $('boost').hidden = !f || time < PAN || time >= PAN + FLY; $('seek').hidden = f; $('big').hidden = !!rec; $('pp2').hidden = time < PAN; $('pp2').classList.toggle('on', !playing); $('pp2').setAttribute('aria-label', playing ? '일시정지' : '재생'); busy = $('pick').hidden; $('depart').hidden = time >= PAN || !!rec; $('depart').textContent = manual ? '이 방향으로 출발' : '바로 출발'; $('hint').hidden = time >= PAN || !!rec; $('pp').textContent = playing ? '일시정지' : time >= TOTAL ? '다시 보기' : '재생'; $('rec').textContent = rec ? '녹화 그만두기' : '영상 파일로 저장'; $('rec').classList.toggle('on', !!rec); $('seek').disabled = !!rec; $('pp').disabled = !!rec || manual; };
function stopRec() { if (rec) { rec.cancel = true; rec.state !== 'inactive' && rec.stop(); rec = null; } }
$('pp').onclick = () => { audio(); if (time >= TOTAL) { time = 0; manual = false; } playing = !playing; if (!playing) wind.g.gain.value = 0; ui(); };
$('seek').oninput = e => { manual = false; time = +e.target.value; pose(time); draw(); ui(); };
$('snd').onclick = () => { snd = !snd; if (mix) mix.gain.value = snd ? 1 : 0; $('snd').textContent = snd ? '소리 끄기' : '소리 켜기'; };
$('rec').onclick = () => {
  if (rec) { stopRec(); playing = false; $('msg').textContent = '녹화를 그만뒀어요.'; return ui(); }
  if (big) { setBig(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => { }); }
  audio(); const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(x => window.MediaRecorder && MediaRecorder.isTypeSupported(x)); if (!type || !out.captureStream) { $('msg').textContent = '이 브라우저는 영상 저장을 지원하지 않아요. PC 크롬에서 열어 주세요.'; return; }
  const st = out.captureStream(30); recDst.stream.getAudioTracks().forEach(x => st.addTrack(x)); const r = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 16e6 }), parts = []; rec = r; r.ondataavailable = e => e.data.size && parts.push(e.data);
  r.onstop = () => { if (r.cancel) return; rec = null; const ext = type.includes('mp4') ? 'mp4' : 'webm'; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(new Blob(parts, { type: type.split(';')[0] })); const a = $('dl'); a.href = url; a.download = `${{ jump: '방방', fly: '비행', seesaw: '시소' }[mode]}_${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}.${ext}`; a.hidden = false; a.click(); $('msg').textContent = '저장했어요. 내려받기가 안 됐으면 아래 버튼을 누르세요.'; ui(); };
  $('dl').hidden = true; time = 0; manual = false; lookPitch = 0; pose(0); draw(); r.start(500); playing = true; $('msg').textContent = `녹화 중이에요. ${Math.round(TOTAL)}초 동안 이 탭을 그대로 두세요.`; ui();
};
document.addEventListener('visibilitychange', () => { if (document.hidden && rec) { stopRec(); playing = false; if (wind) wind.g.gain.value = 0; $('msg').textContent = '다른 탭으로 가서 녹화가 중단됐어요. 다시 눌러 주세요.'; ui(); } });
$('back').onclick = () => { if (big) setBig(false); stopRec(); playing = false; if (wind) wind.g.gain.value = 0; show('pick'); busy = false; mark(false); map.invalidateSize(); if (phone) closeReal(); warm(); };

/* ---------- 불러오는 화면 ---------- */
let cancelled = false, loadPct = 0;
const TIPS = ['비행 모드에서는 화면을 끌어 방향을 바꿔요', '건물을 콕 찍으면 그 건물 앞에서 출발해요', '마지막엔 동네 뒷산이 떨어져요', '노을로 바꾸면 분위기가 달라져요', '한 번 불러온 동네는 다음에 더 빨리 열려요'];
let tipTimer = 0;
let goal = 0, cap = 0, barTimer = 0, creep = 0;
// 진행률은 늘 1%씩 오른다. 단계가 끝나면 빠르게 따라가고, 기다리는 동안에는 다음 단계 앞까지 천천히 오른다
function paint() { $('lbar').style.transform = `scaleX(${loadPct / 100})`; $('lpct').textContent = loadPct + '%'; $('lprog').setAttribute('aria-valuenow', loadPct); }
function stepBar() { if (loadPct < goal) loadPct++; else if (loadPct < cap && ++creep >= 7 + (loadPct - goal) * .35) { creep = 0; loadPct++; } else return; paint(); }
function loading(msg, pct, upTo) {
  if (msg === null) { $('load').hidden = true; clearInterval(tipTimer); clearInterval(barTimer); return; }
  if ($('load').hidden) { loadPct = goal = cap = creep = 0; paint(); $('load').hidden = false; let i = Math.floor(Math.random() * TIPS.length); const next = () => $('ltip').textContent = TIPS[i++ % TIPS.length]; next(); clearInterval(tipTimer); tipTimer = setInterval(next, 4500); clearInterval(barTimer); barTimer = setInterval(stepBar, 45); $('lstop').focus({ preventScroll: true }); }
  goal = Math.max(goal, Math.round(pct || 0)); cap = Math.max(cap, upTo || goal); if ($('lmsg').textContent !== msg) $('lmsg').textContent = msg;
}
async function fillBar() { while (loadPct < 100 && !cancelled) { loadPct++; paint(); await sleep(12); } }
$('lstop').onclick = () => { cancelled = true; busy = false; mark(false); loadId++; loading(null); };

/* ---------- 지역 선택 ---------- */
const map = L.map('map', { zoomControl: true, attributionControl: true }).setView([36.3, 127.9], 7); map.attributionControl.setPrefix('');
L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, attribution: '위성사진 © Esri, Maxar, Earthstar Geographics' }).addTo(map);
L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18 }).addTo(map);
const pin = L.circleMarker([37.5759, 126.9769], { radius: 10, color: '#fff', weight: 3, fillColor: '#ef6a3a', fillOpacity: 1 }).addTo(map); 
const mkTitle = () => mode === 'fly' ? '만약 우리 동네 위를 날 수 있다면?' : mode === 'jump' ? '만약 우리 동네에서 방방이 3배씩 높아진다면?' : '만약 우리 동네에서 3배씩 무거운 게 시소에 앉는다면?';
let sel = null;
let touched = false;
function locate(byHand) {
  const say = m => $('geo').textContent = m; if (!navigator.geolocation) { if (byHand) say('이 브라우저에서는 현재 위치를 쓸 수 없어요.'); return; }
  say('현재 위치를 찾고 있어요…');
  navigator.geolocation.getCurrentPosition(p => { if (touched && !byHand) return say(''); const { latitude: a, longitude: o, accuracy: m } = p.coords; pick(a, o, 17); say(m > 300 ? '현재 위치 근처를 찍었어요. 정확하지 않으면 지도에서 자리를 눌러 주세요.' : '여기서 출발해요.'); },
    e => say(e.code === 1 ? '위치 권한이 꺼져 있어요. 브라우저 설정에서 허용하거나 지도에서 직접 눌러 주세요.' : '현재 위치를 찾지 못했어요. 지도에서 직접 눌러 주세요.'), { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
}
$('here').onclick = () => { touched = true; locate(true); };
function pick(lat, lon, zoom) { sel = { lat, lon }; pin.setLatLng([lat, lon]); if (zoom) map.setView([lat, lon], zoom); $('go').disabled = false; warm(); }
map.on('click', e => { touched = true; $('geo').textContent = ''; const p = e.latlng.wrap(); pick(p.lat, p.lng); });
for (const r of document.querySelectorAll('[name=mode]')) r.onchange = () => setMode(r.value);
for (const r of document.querySelectorAll('[name=sky]')) r.onchange = () => setDusk(r.value === 'dusk');
setMode(document.querySelector('[name=mode]:checked').value); setDusk(document.querySelector('[name=sky]:checked').value === 'dusk');
$('go').onclick = async () => {
  audio(); $('go').disabled = true; $('err').textContent = ''; cancelled = false; busy = true; mark(true); const say = (m, p, c) => cancelled || loading(m, p, c), key = window.VWORLD_KEY || ''; realOn = false; let fell = false;
  if (key) {
    try {
      say('실사 3D 지도를 열고 있어요', 2, 40); const bs = await openReal(key, sel.lat, sel.lon, say), spot = findSpot(bs), off = Math.hypot(spot.x, spot.z); let yaw = 0;
      if (off > 3) yaw = Math.atan2(-spot.x, spot.z); else { let m = 0; for (const b of bs) { const d = Math.hypot(b.x, b.z), v = b.h / Math.max(d, 25); if (v > m) { m = v; yaw = Math.atan2(b.x, -b.z); } } }
      real.lat = sel.lat - spot.z / (D2R * R); real.lon = sel.lon + spot.x / (D2R * R * Math.cos(sel.lat * D2R)); real.yaw = yaw; real.g = await terrain(real.lat, real.lon);
      { const near = r => bs.reduce((m, b) => Math.hypot(b.x - spot.x, b.z - spot.z) < r ? Math.max(m, b.h) : m, 0); if (spot.c < 4) real.g += near(7); // 빈터가 없으면 지붕 위에서 출발
        const roof = near(45) - (spot.c < 4 ? near(7) : 0); lookH = clamp(roof + 9, LOOK0, 120); lookTilt = lookH > 20 ? -.16 : .02; }
      spot.c = Math.min(spot.c, 7.5); baseYaw = yaw; place = [bs, spot]; fitYard(bs, spot, yaw); for (const T of trees) T.visible = false; await warmReal(say); realOn = true;
      $('go').disabled = false; loading(null); cur.title = mkTitle(); cur.real = true; cur.osm = false;
      $('dl').hidden = true; $('msg').textContent = ''; $('seek').max = TOTAL; time = 0; manual = false; lookPitch = 0; playing = true; show('play'); ui(); scrollTo(0, 0); return;
    } catch (e) { if (e.message === 'cancel') { $('go').disabled = false; loading(null); return; } console.warn(e); closeReal(); fell = true; }
  }
  say('동네 건물을 찾고 있어요', 6);
  let bs = await fetchBuildings(sel.lat, sel.lon), spot = bs ? findSpot(bs) : { x: 0, z: 0, c: 99 }, yaw = 0; if (cancelled) { $('go').disabled = false; return; } const failed = !bs, off = Math.hypot(spot.x, spot.z);
  const la = sel.lat - spot.z / (D2R * R), lo = sel.lon + spot.x / (D2R * R * Math.cos(sel.lat * D2R));
  lookH = LOOK0; lookTilt = .02; if (bs) { if (spot.c < 6) bs = bs.filter(b => distTo(b, spot.x, spot.z) >= 6); if (off > 3) yaw = Math.atan2(-spot.x, spot.z); else { let m = 0; for (const b of bs) { const d = Math.hypot(b.x, b.z), v = b.h / Math.max(d, 30); if (d < 200 && v > m) { m = v; yaw = Math.atan2(b.x, -b.z); } } } }
  baseYaw = yaw; place = [bs, spot]; fitYard(bs, spot, yaw); cur.osm = !!bs?.length; cur.few = failed ? 'x' : bs.length < 6 ? 'few' : '';
  const r = await loadGround(la, lo, p => say('위성사진을 불러오고 있어요', 15 + p * 84)); $('go').disabled = false; loading(null); if (r < 0 || cancelled) return;
  cur.title = mkTitle(); cur.real = r > .05;
  if (!cur.real) { $('err').textContent = '위성사진을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'; return; }
  buildTown(bs && bs.map(b => ({ ...b, x: b.x - spot.x, z: b.z - spot.z, p: b.p.map(v => [v[0] - spot.x, v[1] - spot.z]) })), la, lo);
  $('dl').hidden = true; $('msg').textContent = fell ? '실사 3D 지도가 응답하지 않아 위성사진으로 보여드려요.' : cur.few === 'x' ? '건물 정보 서버가 응답하지 않아 건물 없이 보여드려요. 잠시 뒤 다시 해 보세요.' : cur.few ? '이 자리는 공개 지도에 등록된 건물이 거의 없어요. ' : ''; $('seek').max = TOTAL; time = 0; manual = false; lookPitch = 0; playing = true; show('play'); ui(); scrollTo(0, 0);
};
pick(37.5735, 126.9769); show('pick'); map.invalidateSize(); pose(0); requestAnimationFrame(tick); if (crashed && phone) $('err').textContent = '지난번에 휴대폰 메모리가 부족했어요. 이번엔 가벼운 화질로 보여드릴게요.'; locate(false);
window.__test = t => { playing = false; manual = false; time = t; pose(t); draw(); return { ...hud }; }; window.__fly = (sec, sx, sy, bo) => { playing = false; manual = false; if (time < PAN) { time = PAN; fl = null; } stick = { x: sx || 0, y: sy || 0 }; boost = !!bo; for (let i = 0; i < sec * 30; i++) { time += 1 / 30; stepFly(1 / 30); } pose(time); draw(); return fl; }; window.__seek = t => { time = t; }; window.__steps = () => STEPS.map(s => [s.t0, s[3], DROP]); window.__total = () => TOTAL;
}
