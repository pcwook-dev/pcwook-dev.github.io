/* 추억 오락관 3D 그리기
   게임은 320×240 화면 좌표로 네모, 원, 선, 그림, 사람을 그리고, 여기서는 그것을 입체 물체로 바꿔 세운다.
   카메라는 z=0 평면이 화면에 꼭 맞도록 치우친 원근을 쓰고, 깊이가 다른 물체는 시선을 따라 밀어 놓으므로
   보이는 자리와 누르는 자리가 2D와 똑같다. */
window.make3D = function ({ W = 320, H = 240, calm = false } = {}) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const gl = cv.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true }); if (!gl) return null;
  const COARSE = matchMedia('(pointer: coarse)').matches, TAU = Math.PI * 2, SHN = COARSE ? 1024 : 2048;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
  let seedN = 7; const seed = () => (seedN = (seedN * 16807) % 2147483647) / 2147483647, seeded = n => { seedN = n * 7919 + 13; };

  /* ───── 셰이더 ───── */
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
uniform mat4 uVP,uSVP; uniform vec3 uEye,uSun,uSunC,uSkyC,uGndC,uFogC; uniform float uFog,uTime,uTx,uDim; uniform vec3 uDimC;
`, LIT = `uniform sampler2DShadow uSh; out vec4 o;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float shade(vec3 p,vec3 n){vec4 q=uSVP*vec4(p+n*1.1,1.);vec3 c=q.xyz*.5+.5;if(c.x<0.||c.y<0.||c.x>1.||c.y>1.||c.z>1.)return 1.;float s=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture(uSh,vec3(c.xy+vec2(i,j)*uTx*1.4,c.z-.0012));vec2 e=abs(c.xy-.5)*2.;return mix(s/9.,1.,smoothstep(.86,1.,max(e.x,e.y)));}
vec3 lin(vec3 c){return c*c*(c*.305+.682)+c*.0125;}
vec3 fin(vec3 c,vec3 p){float d=length(p-uEye);c=mix(c,uFogC,1.-exp(-max(0.,d-430.)*uFog));c=c*1.06;c=mix(c,1.-exp(-c*1.5),smoothstep(.55,1.6,max(c.r,max(c.g,c.b))));return mix(pow(max(c,0.),vec3(1./2.2)),uDimC,uDim);}
vec3 lit(vec3 al,vec3 n,vec3 p,float gls){vec3 v=normalize(uEye-p),h=normalize(v+uSun);float nl=dot(n,uSun),d=max(nl,0.),sh=d>0.?shade(p,n):0.;vec3 am=mix(uGndC,uSkyC,n.y*.35+n.z*.2+.45);float sp=pow(max(dot(n,h),0.),mix(14.,90.,gls))*gls;float rim=pow(1.-max(dot(n,v),0.),3.);return al*(am+uSunC*d*sh)+uSunC*sp*(.25+.75*sh)*.5+uSkyC*rim*.1;}
`;
  const prog = (vs, fs) => {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, HEAD + s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = [gl.getUniformLocation(p, a.name), a.type]; } return { p, u };
  };
  const U = {}, use = P => { gl.useProgram(P.p); for (const k in P.u) { const [l, t] = P.u[k], v = U[k]; if (v === undefined) continue; if (t === gl.FLOAT) gl.uniform1f(l, v); else if (t === gl.FLOAT_VEC3) v.length > 3 ? gl.uniform3fv(l, v) : gl.uniform3f(l, v[0], v[1], v[2]); else if (t === gl.FLOAT_MAT4) gl.uniformMatrix4fv(l, false, v); else gl.uniform1i(l, v); } };
  const BOXV = `layout(location=0)in vec4 aS;layout(location=1)in vec3 aP;layout(location=2)in vec4 iC;layout(location=3)in vec4 iH;layout(location=4)in vec4 iQ;layout(location=5)in vec4 iK;layout(location=6)in vec2 iX;
vec3 rot(vec3 v){return v+2.*cross(iQ.xyz,cross(iQ.xyz,v)+iQ.w*v);}
vec3 loc(){float R=iH.w,b=iX.x;if(R<0.)return vec3(aS.zw*aP.x,aP.y*aP.z)*iH.xyz;return vec3(aS.xy*(iH.xy-R)+aS.zw*(R-b*(1.-aP.x)),aP.z*(iH.z-b)+b*aP.y*aP.z);}
`;
  const boxP = prog(BOXV + `out vec3 vP,vN,vL,vM;flat out vec4 vK;flat out vec3 vH;flat out vec2 vX;void main(){vec3 l=loc();vL=l;vH=iH.xyz;vP=iC.xyz+rot(l);vec3 n=vec3(aS.zw*aP.x,aP.y*aP.z);if(iH.w<0.)n=normalize(n/iH.xyz);if(length(n)<.01)n=vec3(0,0,aP.z);vM=n;vN=rot(n);vK=iK;vX=vec2(iC.w,iX.y);gl_Position=uVP*vec4(vP,1.);}`, LIT + `in vec3 vP,vN,vL,vM;flat in vec4 vK;flat in vec3 vH;flat in vec2 vX;uniform sampler2D uTex;
void main(){vec3 n=normalize(vN),al=lin(vK.rgb);int m=int(vX.x+.5);float g=.16;float a=vK.a;
if(vX.y>=0.){vec2 u=vL.xy/vH.xy*.5+.5;vec3 an=abs(vM);if(an.y>an.z&&an.y>an.x)u.y=vL.z/vH.z*.5+.5;else if(an.x>an.z)u.x=vL.z/vH.z*.5+.5;u=clamp(u,.02,.98);vec2 c=vec2(mod(vX.y,16.),floor(vX.y/16.));vec4 t=texture(uTex,(c+vec2(.0625)+vec2(u.x,1.-u.y)*.875)/16.);al=lin(t.rgb/max(t.a,.01));}
if(m==1){vec2 q=abs(n.y)>.5?vP.xz:vP.xy;al*=.84+.34*vn(q*.9)*vn(q*.13+4.)+.1*vn(q*3.1);g=.03;}
else if(m==2){vec2 q=abs(n.y)>.4?vP.xz:vP.xy;float w=vn(q*vec2(.05,.1)+uTime*vec2(.5,.7))+.5*vn(q*vec2(.11,.23)-uTime*vec2(.6,.4));n=normalize(n+vec3((w-.7)*.5,0.,(vn(q*.12+uTime*.6)-.5)*.5));al*=.75+.4*w;al+=smoothstep(1.08,1.3,w)*.25;g=.9;}
else if(m==3){o=vec4(fin(al*1.5,vP),a);return;}
else if(m==4)g=.75;
else if(m==5){vec2 q=abs(n.y)>.5?vP.xz:vP.xy;float s=floor(q.y/9.);al*=.86+.16*h21(vec2(s,floor((q.x+s*37.)/70.)))+.1*vn(q*vec2(.09,1.3));al*=1.-.28*smoothstep(.44,.5,abs(fract(q.y/9.)-.5));g=.35;}
else if(m==6){vec2 q=abs(n.y)>.5?vP.xz:vP.xy;al*=.93+.12*vn(q*.12);g=.3;}
else if(m==7){vec2 q=vL.xy;al*=.9+.18*vn(q*.35)+.06*vn(q*2.);vec2 e=smoothstep(vH.xy,vH.xy-34.,abs(q));al*=.62+.38*min(e.x,e.y);g=.12;}
o=vec4(fin(lit(al,n,vP,g),vP),a);}`);
  const boxS = prog(BOXV + 'void main(){gl_Position=uSVP*vec4(iC.xyz+rot(loc()),1.);}', 'void main(){}');
  const SPV = `layout(location=0)in vec3 aG;layout(location=2)in vec4 iC;layout(location=3)in vec4 iS;uniform sampler2D uHt;out vec2 vU;flat out vec2 vC;flat out vec4 vS;out vec3 vP;
void main(){vec2 c=vec2(mod(iS.w,16.),floor(iS.w/16.));vC=c;vS=iS;vec2 u=aG.xy;vU=u;float h=textureLod(uHt,(c+vec2(.03125)+u*.9375)/16.,0.).r;vec2 q=(u-.5)*vec2(iS.z,-1.)*iC.w;float s=sin(iS.x),k=cos(iS.x);vP=iC.xyz+vec3(q.x*k-q.y*s,q.x*s+q.y*k,h*iS.y*aG.z);gl_Position=MAT*vec4(vP,1.);}
`;
  const sprP = prog(SPV.replace('MAT', 'uVP'), LIT + `in vec2 vU;flat in vec2 vC;flat in vec4 vS;in vec3 vP;uniform sampler2D uTex,uHt;float ht(vec2 u){return textureLod(uHt,(vC+vec2(.03125)+clamp(u,0.,1.)*.9375)/16.,0.).r;}
void main(){vec4 t=texture(uTex,(vC+vec2(.015625)+vU*.96875)/16.);if(t.a<.35)discard;float e=.035;vec2 g=vec2(ht(vU+vec2(e,0))-ht(vU-vec2(e,0)),ht(vU+vec2(0,e))-ht(vU-vec2(0,e)));g=vec2(g.x*vS.z,-g.y);float s=sin(vS.x),k=cos(vS.x);vec3 n=normalize(vec3(-vec2(g.x*k-g.y*s,g.x*s+g.y*k)*1.5,1.));o=vec4(fin(lit(lin(t.rgb/max(t.a,.01))*1.05,n,vP,.55),vP),smoothstep(.35,.7,t.a));}`);
  const sprS = prog(SPV.replace('MAT', 'uSVP'), 'in vec2 vU;flat in vec2 vC;uniform sampler2D uTex;void main(){if(texture(uTex,(vC+vec2(.015625)+vU*.96875)/16.).a<.5)discard;}');
  const quadP = prog('layout(location=0)in vec3 aP;layout(location=1)in vec4 aK;out vec3 vP;out vec4 vK;void main(){vP=aP;vK=aK;gl_Position=uVP*vec4(aP,1.);}', LIT + 'in vec3 vP;in vec4 vK;uniform vec3 uNq;void main(){o=vec4(fin(lit(lin(vK.rgb)*(.94+.1*vn(vP.xz*.7)),uNq,vP,.08),vP),vK.a);}');
  const skyP = prog('out vec2 vU;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vU=p;gl_Position=vec4(p*2.-1.,1.,1.);}', `in vec2 vU;out vec4 o;uniform vec3 uCol[4];uniform float uHz,uStar,uSunK;uniform vec3 uSunP;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){float t=clamp((1.-vU.y)/uHz,0.,1.)*3.;vec3 c=t<1.?mix(uCol[0],uCol[1],t):t<2.?mix(uCol[1],uCol[2],t-1.):mix(uCol[2],uCol[3],t-2.);vec2 q=(vU-uSunP.xy)*vec2(1.333,1.);float d=length(q);c+=uSunK*(vec3(1.,.9,.65)*smoothstep(uSunP.z,uSunP.z*.82,d)*.9+vec3(1.,.75,.45)*.28*exp(-d*5.));
if(uStar>0.){vec2 g=vU*vec2(80.,60.),i=floor(g);float r=h21(i);vec2 f=fract(g)-.5-.6*(vec2(h21(i+3.),h21(i+7.))-.5);c+=uStar*step(.9,r)*smoothstep(.16,.02,length(f))*(.6+.4*sin(uTime*2.+r*60.));}o=vec4(mix(c,uDimC,uDim),1.);}`);

  /* ───── 모양 ───── */
  const attr = (i, n, st, off, div) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, st * 4, off * 4); gl.vertexAttribDivisor(i, div); };
  const boxMesh = (S, P) => {  // 모서리를 둥글린 상자. 반지름에 따라 공, 동전, 막대, 타일이 모두 나옴
    const loops = [], o = [], ang = []; for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= S; i++) { const a = (a0 + i / S) * Math.PI / 2; ang.push([sx, sy, Math.cos(a), Math.sin(a)]); }
    for (let i = P; i >= 0; i--) { const f = i / P * Math.PI / 2; loops.push(ang.map(a => [...a, Math.cos(f), Math.sin(f), 1])); } for (let i = 0; i <= P; i++) { const f = i / P * Math.PI / 2; loops.push(ang.map(a => [...a, Math.cos(f), Math.sin(f), -1])); }
    const n = ang.length; for (let l = 0; l < loops.length - 1; l++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, [a, b, c, d] = [loops[l][i], loops[l][j], loops[l + 1][i], loops[l + 1][j]]; o.push(...a, ...c, ...b, ...b, ...c, ...d); }
    const cap = (L, z) => { for (let i = 0; i < n; i++) { const a = L[i], b = L[(i + 1) % n], m = [0, 0, 0, 0, 0, 1, z]; o.push(...(z > 0 ? [...m, ...a, ...b] : [...m, ...b, ...a])); } }; cap(loops[0], 1); cap(loops.at(-1), -1); return new Float32Array(o);
  };
  const NB = 18, NS = 8, NQ = 7, buffer = () => gl.createBuffer();
  const vboOf = a => { const b = buffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); return b; };
  const MESH = [boxMesh(COARSE ? 3 : 4, COARSE ? 2 : 3), boxMesh(1, 1), boxMesh(COARSE ? 9 : 14, COARSE ? 3 : 5)].map(a => ({ b: vboOf(a), n: a.length / 7 }));
  const GR = COARSE ? 14 : 20, grid = (() => { const o = []; for (const z of [1, -1]) for (let y = 0; y < GR; y++) for (let x = 0; x < GR; x++) { const q = (i, j) => [(x + i) / GR, (y + j) / GR, z]; o.push(...q(0, 0), ...q(0, 1), ...q(1, 0), ...q(1, 0), ...q(0, 1), ...q(1, 1)); } const a = new Float32Array(o); return { b: vboOf(a), n: a.length / 3 }; })();
  class List {  // 물체를 모아 한 번에 보냄
    constructor(w, n = 256) { this.w = w; this.a = new Float32Array(w * n); this.n = 0; this.b = buffer(); this.size = 0; }
    add() { const i = this.n * this.w; if (i + this.w > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; } this.n++; return i; }
    up() { if (!this.n) return; gl.bindBuffer(gl.ARRAY_BUFFER, this.b); const k = this.n * this.w; if (k > this.size) { this.size = this.a.length; gl.bufferData(gl.ARRAY_BUFFER, this.a, gl.DYNAMIC_DRAW); } else gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.a, 0, k); }
  }
  const vao = (mesh, list, kind) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); if (kind === 'quad') { gl.bindBuffer(gl.ARRAY_BUFFER, list.b); attr(0, 3, NQ, 0, 0); attr(1, 4, NQ, 3, 0); return v; } gl.bindBuffer(gl.ARRAY_BUFFER, mesh.b); if (kind === 'spr') attr(0, 3, 3, 0, 0); else { attr(0, 4, 7, 0, 0); attr(1, 3, 7, 4, 0); } gl.bindBuffer(gl.ARRAY_BUFFER, list.b); if (kind === 'spr') { attr(2, 4, NS, 0, 1); attr(3, 4, NS, 4, 1); } else { for (let i = 0; i < 4; i++) attr(2 + i, 4, NB, i * 4, 1); attr(6, 2, NB, 16, 1); } return v; };
  const bundle = () => { const L = { hi: new List(NB), lo: new List(NB), rnd: new List(NB, 64), gr: new List(NB, 32), glass: new List(NB, 64), spr: new List(NS, 64), quad: new List(NQ, 128) }; L.v = { hi: vao(MESH[0], L.hi), lo: vao(MESH[1], L.lo), rnd: vao(MESH[2], L.rnd), gr: vao(MESH[2], L.gr), glass: vao(MESH[0], L.glass), spr: vao(grid, L.spr, 'spr'), quad: vao(null, L.quad, 'quad') }; L.clear = () => { for (const k of KINDS) L[k].n = 0; }; L.up = () => { for (const k of KINDS) L[k].up(); }; return L; };
  const KINDS = ['hi', 'lo', 'rnd', 'gr', 'glass', 'spr', 'quad'], live = bundle(); let L = live;

  /* ───── 그림 문자 창고 ───── */
  const CELL = 128, HC = 32, tex = (n, min) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); return t; };
  const atlas = tex(CELL * 16, gl.LINEAR_MIPMAP_LINEAR), hts = tex(HC * 16, gl.LINEAR); gl.bindTexture(gl.TEXTURE_2D, atlas); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3); gl.generateMipmap(gl.TEXTURE_2D);
  const pad = document.createElement('canvas'); pad.width = pad.height = CELL; const pc = pad.getContext('2d', { willReadFrequently: true }); let cells = new Map(), nextCell = 0, dirty = false;
  function cell(key, draw) {
    let q = cells.get(key); if (q) return q; if (nextCell >= 256) { cells = new Map(); nextCell = 0; }
    pc.setTransform(1, 0, 0, 1, 0, 0); pc.clearRect(0, 0, CELL, CELL); draw(pc); const im = pc.getImageData(0, 0, CELL, CELL), a = im.data, N = HC, on = new Float32Array(N * N); let full = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) s += a[((y * 4 + j) * CELL + x * 4 + i) * 4 + 3] > 110 ? 1 : 0; on[y * N + x] = s / 16; if (s > 8) full++; }
    const D = new Float32Array(N * N); let mx = 1; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (on[y * N + x] < .5) continue; let d = 7; for (let j = -7; j <= 7; j++) for (let i = -7; i <= 7; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= N || Y >= N || on[Y * N + X] < .5) d = Math.min(d, Math.hypot(i, j)); } D[y * N + x] = d; mx = Math.max(mx, d); }
    const hq = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0, w = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const u = Math.min(1, D[Y * N + X] / mx); s += Math.sqrt(1 - (1 - u) * (1 - u)); w++; } hq[(y * N + x) * 4] = s / w * 255; hq[(y * N + x) * 4 + 3] = 255; }
    q = { i: nextCell++, full: full / N / N }; const X = q.i % 16, Y = q.i >> 4; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.bindTexture(gl.TEXTURE_2D, atlas); gl.texSubImage2D(gl.TEXTURE_2D, 0, X * CELL, Y * CELL, gl.RGBA, gl.UNSIGNED_BYTE, pad); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.bindTexture(gl.TEXTURE_2D, hts); gl.texSubImage2D(gl.TEXTURE_2D, 0, X * HC, Y * HC, N, N, gl.RGBA, gl.UNSIGNED_BYTE, hq); cells.set(key, q); dirty = true; return q;
  }
  const emoji = e => cell(e, d => { d.font = `${CELL * .8}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`; d.textAlign = 'center'; d.textBaseline = 'middle'; d.fillStyle = '#fff'; d.fillText(e, CELL / 2, CELL / 2 + CELL * .05); });
  const picture = im => cell(im, d => { d.imageSmoothingEnabled = true; d.imageSmoothingQuality = 'high'; d.drawImage(im, 0, 0, im.width, im.height, 0, 0, CELL, CELL); const q = d.getImageData(0, 0, CELL, CELL).data, n = CELL * CELL * 4 - 1, o = CELL * .05; if (q[3] > 250 && q[n] > 250 && q[CELL * 4 - 1] > 250) { [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].forEach(([x, y], i) => { d.globalAlpha = 1 / (i + 2); d.drawImage(im, 0, 0, im.width, im.height, x * o, y * o, CELL, CELL); }); d.globalAlpha = 1; } });

  /* ───── 색 ───── */
  const cols = new Map(), rgba = s => {
    let q = cols.get(s); if (q) return q; if (s[0] === '#') { let h = s.slice(1); if (h.length < 5) h = [...h].map(x => x + x).join(''); q = [0, 2, 4, 6].map(i => i < h.length ? parseInt(h.slice(i, i + 2), 16) / 255 : 1); } else { const n = s.match(/[\d.]+/g).map(Number); q = [n[0] / 255, n[1] / 255, n[2] / 255, n[3] ?? 1]; }
    if (cols.size > 3000) cols.clear(); cols.set(s, q); return q;
  }, tone = (s, k) => { const q = rgba(s); return [q[0] * k, q[1] * k, q[2] * k, q[3]].map(v => Math.min(1, v)); }, C = c => typeof c === 'string' ? rgba(c) : c;

  /* ───── 물체 놓기. 화면 좌표(x 오른쪽, y 아래)와 z(앞쪽 +) ───── */
  const NOQ = [0, 0, 0, 1];
  function put(x, y, z, hx, hy, hz, R, b, col, { m = 0, q = NOQ, t = -1, lo = false } = {}) {
    const k = C(col), big = R < 0 || R >= 9 && R > Math.min(hx, hy) * .9, l = k[3] < .99 ? big ? L.gr : L.glass : big ? L.rnd : lo ? L.lo : L.hi, i = l.add(), a = l.a; if (R >= 0) { R = Math.min(R, hx, hy); b = Math.min(b, R, hz); }
    a[i] = x - 160; a[i + 1] = 120 - y; a[i + 2] = z; a[i + 3] = m; a[i + 4] = hx; a[i + 5] = hy; a[i + 6] = hz; a[i + 7] = R; a[i + 8] = q[0]; a[i + 9] = q[1]; a[i + 10] = q[2]; a[i + 11] = q[3]; a[i + 12] = k[0]; a[i + 13] = k[1]; a[i + 14] = k[2]; a[i + 15] = k[3]; a[i + 16] = b; a[i + 17] = t;
  }
  const quatTo = (dx, dy, dz) => { const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; if (dx < -.9999) return [0, 0, 1, 0]; const w = 1 + dx, n = Math.hypot(w, dz, dy); return [0, -dz / n, dy / n, w / n]; };
  const ballAt = (x, y, z, r, col, o) => put(x, y, z, r, r, r, r, r, col, o), egg = (x, y, z, a, b, d, col, o) => put(x, y, z, a, b, d, Math.min(a, b), Math.min(a, b, d), col, o);
  const dome = (x, y, z, a, b, d, col, o) => put(x, y, z, a, b, d, -1, 0, col, o);  // 진짜 타원 공: 언덕과 섬
  const rod = (x0, y0, z0, x1, y1, z1, r, col, o) => put((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + r, r, r, r, r, col, { q: quatTo(x1 - x0, y0 - y1, z1 - z0), ...o });
  const box = (x, y, z, w, h, d, col, o = {}) => put(x, y, z, w / 2, h / 2, d / 2, o.r ?? Math.min(w, h) * .08, o.b ?? Math.min(w, h, d) * .08, col, { lo: o.r === 0, ...o });
  const quad4 = (a, b, c, d, col) => { const k = C(col); for (const p of [a, b, c, b, d, c]) { const i = L.quad.add(), v = L.quad.a; v[i] = p[0] - 160; v[i + 1] = 120 - p[1]; v[i + 2] = p[2]; v[i + 3] = k[0]; v[i + 4] = k[1]; v[i + 5] = k[2]; v[i + 6] = k[3]; } };
  const FLAT = [Math.SQRT1_2, 0, 0, Math.SQRT1_2], coinV = (x, y, z, r, h, col, o) => put(x, y, z, r, r, h / 2, r, Math.min(h * .4, r * .5), col, { q: FLAT, ...o });  // 눕힌 원판

  /* ───── 카메라와 무대 상태 ───── */
  let E = null, cam = { x: 160, y: 120, D: 430 }, order = 0, GW = 80, GH = 60, top = new Float32Array(GW * GH), G0 = null, pend = null, last = null, overlay = [], later = [], alpha = 1, mat = [1, 0, 0, 1, 0, 0], stackM = [], front = 0, clock = 0, used = false;
  const zOn = (y, g = E.g) => { const a = y - cam.y, b = g - cam.y; return a < 4 ? -2600 : cam.D * (1 - b / a); }, far = z => (cam.D - z) / cam.D;
  const px = (x, z) => cam.x + (x - cam.x) * far(z), py = (y, z) => cam.y + (y - cam.y) * far(z);  // 화면 자리를 지키며 깊이 z로 밀어 놓은 자리
  const peek = (x, y) => { const i = clamp(x / 4 | 0, 0, GW - 1), j = clamp(y / 4 | 0, 0, GH - 1); return top[j * GW + i]; };
  const under = (x, y, w, h) => { const a = x + w * .1, b = x + w * .5, c = x + w * .9, d = y + h * .1, e = y + h * .5, f = y + h * .9; return Math.max(peek(a, d), peek(b, d), peek(c, d), peek(a, e), peek(b, e), peek(c, e), peek(a, f), peek(b, f), peek(c, f)); };
  const raise = (x, y, w, h, z) => { const i0 = clamp(Math.floor(x / 4 + .3), 0, GW - 1), i1 = clamp(Math.ceil((x + w) / 4 - .3) - 1, i0, GW - 1), j0 = clamp(Math.floor(y / 4 + .3), 0, GH - 1), j1 = clamp(Math.ceil((y + h) / 4 - .3) - 1, j0, GH - 1); for (let j = j0; j <= j1; j++) top.fill(z, j * GW + i0, j * GW + i1 + 1); };
  const base = bottom => E.ground && bottom > E.g + 1 ? Math.min(150, zOn(bottom)) : 0;
  const feet = y => !E.ground ? peek(160, y) * 0 : E.deep ? Math.max(E.zmin ?? -2600, Math.min(150, zOn(y))) : base(y);
  function lay(x, y, w, h, col) {  // 바닥에 눕혀 놓는 무늬
    const g = E.g - (order += .012) * 1.2, p = (X, Y) => { const z = Math.max(E.zmin ?? -2600, Math.min(200, zOn(Y, g))); return [px(X, z), g, z]; }, y0 = Math.max(y, cam.y + 5); if (y + h <= y0) return; quad4(p(x, y0), p(x + w, y0), p(x, y + h), p(x + w, y + h), col);
  }
  const DARK = new Set(['#2a1c1a', '#1b2130', '#1a0f0c']), hold = p => { flush(); pend = p; }, flush = () => { const p = pend; pend = null; if (p) p.go(); };
  const c = {
    g3: true, canvas: cv, imageSmoothingEnabled: false, get globalAlpha() { return alpha; }, set globalAlpha(v) { alpha = v; }, font: '', fillStyle: '',
    save() { stackM.push([...mat]); }, restore() { if (stackM.length) mat = stackM.pop(); }, translate(x, y) { mat[4] += mat[0] * x + mat[2] * y; mat[5] += mat[1] * x + mat[3] * y; }, rotate(a) { const s = Math.sin(a), k = Math.cos(a), [p, q, r, t] = mat; mat[0] = p * k + r * s; mat[1] = q * k + t * s; mat[2] = r * k - p * s; mat[3] = t * k - q * s; }, scale(a, b) { mat[0] *= a; mat[1] *= a; mat[2] *= b; mat[3] *= b; }, setTransform() { mat = [1, 0, 0, 1, 0, 0]; },
    measureText: s => ({ width: [...s].reduce((n, ch) => n + (ch > '~' ? 12 : 7), 0) }),
    after(f) { later.push(f); },

    rect(x, y, w, h, s) {
      let k = rgba(s); if (w < 0) { x += w; w = -w; } if (w <= 0 || h <= 0) return; if (alpha < 1) k = [k[0], k[1], k[2], k[3] * alpha]; if (k[3] < .02) return;
      if (x + w < -60 || x > 380 || y > 300 || y + h < -60) return;
      if (G0) { G0.push({ t: 'r', x, y, w, h, k, b: y + h }); return; }
      if (pend) { const p = pend, near = p.t === 'r' && x >= p.x && y >= p.y && x + w <= p.x + p.w + .5 && y + h <= p.y + p.h + .5 && x - p.x <= 3.1 && y - p.y <= 3.1 && p.x + p.w - x - w <= 3.1 && p.y + p.h - y - h <= 3.1; if (near) pend = null; else flush(); }
      if (!E) { E = ENV.plain; if (w >= 300 && h >= 190) { stage('plain', k); return; } stage('plain', [.1, .12, .2, 1]); }
      if (DARK.has(s) && w > 4 && h > 4 && k[3] > .99 && !(w >= 300)) { const a = alpha; return hold({ t: 'r', x, y, w, h, go() { const q = alpha; alpha = a; solid(x, y, w, h, k); alpha = q; } }); }
      solid(x, y, w, h, k, s);
    },
    disc(x, y, r, s) {
      if (r <= 0 || x < -60 || x > 380 || y < -60 || y > 300) return; let k = rgba(s); if (alpha < 1) k = [k[0], k[1], k[2], k[3] * alpha]; if (k[3] < .02) return;
      if (G0) { G0.push({ t: 'd', x, y, r, k, b: y + r }); return; } if (!E) stage('plain', [.1, .12, .2, 1]);
      if (pend) { if (pend.t === 'd' && Math.hypot(pend.x - x, pend.y - y) < 1.5 && r >= pend.r - 6 && r < pend.r) pend = null; else flush(); }
      if (s === '#2a1c1a' && r > 2) return hold({ t: 'd', x, y, r, go() { round(x, y, r, k); } }); round(x, y, r, k);
    },
    line(x0, y0, x1, y1, w, s) {
      let k = rgba(s); if (alpha < 1) k = [k[0], k[1], k[2], k[3] * alpha]; if (G0) { G0.push({ t: 'l', x0, y0, x1, y1, w, k, b: Math.max(y0, y1) + w / 2 }); return; } if (!E) stage('plain', [.1, .12, .2, 1]);
      if (pend) { const p = pend; if (p.t === 'l' && p.x0 === x0 && p.y0 === y0 && w < p.w) pend = null; else flush(); } const go = () => stick(x0, y0, x1, y1, w, k); if (s === '#2a1c1a' && w >= 3) return hold({ t: 'l', x0, y0, w, go }); go();
    },
    sp(e, x, y, s, flip, im) {
      flush(); if (!E) stage('plain', [.1, .12, .2, 1]); const X = mat[0] * x + mat[2] * y + mat[4], Y = mat[1] * x + mat[3] * y + mat[5], a = -Math.atan2(mat[1], mat[0]), q = im ? picture(im) : emoji(e), d = s * (E.ground ? .3 : .26), z0 = Math.max(peek(X, Y), E.feetAll ? feet(Y + s * .44) : base(Y + s * .44)) + front, z = z0 + d * .55, f = far(z), i = L.spr.add(), v = L.spr.a;
      if (X < -60 || X > 380 || Y < -60 || Y > 300) { L.spr.n--; return; } const S = s * (im ? 1 : 1.16);
      v[i] = px(X, z) - 160; v[i + 1] = 120 - py(Y, z); v[i + 2] = z; v[i + 3] = S * f; v[i + 4] = a; v[i + 5] = d * f * .62; v[i + 6] = flip ? -1 : 1; v[i + 7] = q.i; raise(X - s * .3, Y - s * .3, s * .6, s * .6, z + d * .4); last = null;
    },
    drawImage(im, ...a) {  // 블록 나라: 한 칸짜리 그림은 정육면체로
      if (a.length > 4) a = a.slice(4); let [x, y, w = im.width, h = im.height] = a; if (x > 330 || x + w < -10 || y > 260 || y + h < 0) return; flush(); const q = picture(im); if (!E) stage('craft'); if (q.full < .93) return c.sp(0, x + w / 2, y + h / 2, w, false, im);
      const big = w >= 18, z0 = big ? 0 : under(x, y, w, h), t = im.back ? 1 : big ? 15 : 3, z = z0 + t, f = far(z); put(px(x + w / 2, z), py(y + h / 2, z), z - t / 2, w / 2 * f, h / 2 * f, t / 2, .5, .4, alpha < 1 ? [1, 1, 1, .4] : '#fff', { t: q.i, m: 1 }); raise(x, y, w, h, z);
    },
    spot(x, y, r, dark = .5, drop = 0) {  // 바닥에 붙은 부드러운 그림자. 물건이 떠 보이지 않게 함
      flush(); const z = feet(y), f = far(z), X = px(x, z), g = E.g - 1.1 + drop, N = 14; for (const [k, a] of [[1.5, .16], [1.15, .26], [.75, .5]]) for (let i = 0; i < N; i++) { const p = q => { const t = Math.min(q, N) / N * TAU; return [X + r * f * (.12 + Math.cos(t) * k), g - (1.5 - k) * .3, z + r * f * (Math.sin(t) * k * .8)]; }, o = [X + r * f * .12, g - (1.5 - k) * .3, z]; quad4(o, o, p(i), p(i + 1), [.1, .05, .06, a * dark * 2]); }
    },
    roll(x, y, r, turn, col, drop = 0) {  // 바닥에 닿아서 구르는 공. 손가락 구멍과 무늬가 함께 돌아감
      c.spot(x, y, r, .62, drop); const z = feet(y), f = far(z), q = r * f, X = px(x, z), Y = E.g + drop - q, s = Math.sin(turn), k = Math.cos(turn), on = (a, b, d, w, hue) => { const n = Math.hypot(a, b, d), A = a / n, B = b / n, D = d / n; ballAt(X + A * q * .95, Y - (B * k + D * s) * q * .95, z + (D * k - B * s) * q * .95, w * q, hue, { m: 4 }); };
      ballAt(X, Y, z, q, col, { m: 4 }); for (const [a, b] of [[-.2, .1], [.2, .1], [0, -.26]]) on(a, b, .9, .125, '#101a3c'); for (let i = 0; i < 16; i++) { const t = i / 16 * TAU; on(Math.cos(t) * .55 + .45 * Math.sin(t), Math.sin(t), -Math.cos(t) * .85, .12, i % 2 ? '#8fb0f5' : '#5f86e0'); } last = null;
    },
    pie(X, Y, r, n, turn, C) {  // 돌림판: 매끈한 부채꼴과 둥근 테두리
      flush(); put(X, Y, 4, r + 3, r + 3, 4, r + 3, 1.5, '#f4f1e8', { m: 4 }); const z = 8.3, at = (a, q) => [X + Math.sin(a) * q, Y - Math.cos(a) * q, z], m = Math.ceil(72 / n); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = (i - .5 + turn + j / m) / n * 6.28319, b = (i - .5 + turn + (j + 1) / m) / n * 6.28319; quad4(at(a, 0), at(b, 0), at(a, r), at(b, r), C[i % C.length]); }
      for (let i = 0; i < n; i++) { const a = (i - .5 + turn) / n * 6.28319, p = at(a, r); rod(X, Y, z, p[0], p[1], z, .9, '#f4f1e8', { m: 4 }); } ballAt(X, Y, z, 5, '#f4f1e8', { m: 4 }); raise(X - r, Y - r, r * 2, r * 2, z); last = null;
    },
    land(f, to, col, rim, x0 = -6, x1 = 326) {  // 울퉁불퉁한 땅과 동굴 벽: 매끈한 면과 둥근 가장자리
      flush(); if (!E) stage('plain', [.1, .12, .2, 1]); const z = Math.max(26, to > 200 ? base(to) + 2 : 0), k = C(col), S = 6, N = 6, sh = j => { const q = to < f(160) ? .45 + .55 * j / N : 1 - .55 * j / N; return [k[0] * q, k[1] * q, k[2] * q, 1]; }, P = (x, y, d = z) => [px(x, d), py(y, d), d]; for (let x = x0; x < x1; x += S) { const X = Math.min(x1, x + S), a = f(x), b = f(X); for (let j = 0; j < N; j++) { const u = j / N, v = (j + 1) / N; quad4(P(x, a + (to - a) * u), P(X, b + (to - b) * u), P(x, a + (to - a) * v), P(X, b + (to - b) * v), sh(to < a ? N - j : j)); } rod(...P(x, a, z - 2), ...P(X, b, z - 2), 3.2, rim, { m: 4 }); rod(...P(x, a, z - 14), ...P(X, b, z - 14), 3.4, rim, { m: 4 }); raise(x, Math.min(a, to), S, Math.abs(to - a), z); } last = null;
    },
    road(f, d, a, b) {  // 구불구불한 찻길: 토막마다 비스듬히 이어 붙임
      flush(); if (!E) stage('plain', rgba(a)); const S = 8, off = ((d % S) + S) % S, w = (l, r, y0, y1, z, col) => { const u = f(y0), v = f(y1); quad4([l < -200 ? 0 : u + l, y0, z], [r > 200 ? 320 : u + r, y0, z], [l < -200 ? 0 : v + l, y1, z], [r > 200 ? 320 : v + r, y1, z], col); };
      for (let y = 12 + off - S; y < 244; y += S) { const q = Math.floor((d - y - 1) / 24) & 1; w(-999, 999, y, y + S, .2, q ? a : b); w(-74, 74, y, y + S, .5, q ? '#f4f4f4' : '#e0402f'); w(-69, 69, y, y + S, .8, '#4a5060'); if (q) { w(-24, -22, y, y + S, 1.1, '#c9ccd4'); w(22, 24, y, y + S, 1.1, '#c9ccd4'); } } raise(0, 16, 320, 228, 1.3); last = null;
    },
    tile(x, y, s, col, t = Math.min(8, s * .24)) { flush(); const z0 = under(x, y, s, s), z = z0 + t, f = far(z), w = s - 1.4; put(px(x + s / 2, z), py(y + s / 2, z), z - t / 2, w / 2 * f, w / 2 * f, t / 2, s * .15, Math.min(2.2, t * .4), col, { m: 4 }); raise(x, y, s, s, z); last = null; },
    text(s, x, y, size, col, align = 'left', edge) { flush(); overlay.push(q => c.say(q, s, x, y, size, col, align, edge)); },
    say(q, s, x, y, size, col, align, edge) {
      q.font = `${size > 30 ? 'italic ' : ''}${size > 12 ? 900 : 800} ${size * (size > 12 ? .96 : .98)}px Pretendard,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif`; q.textAlign = align; q.textBaseline = 'alphabetic'; const b = y + size * .87; q.lineJoin = 'round';
      if (edge) { q.strokeStyle = edge; q.lineWidth = size > 12 ? size * .17 : 3; q.strokeText(s, x, b); } q.fillStyle = col; q.fillText(s, x, b);
    },
    bar(x, y, w, h, u, col) { flush(); overlay.push(q => { const r = (X, Y, A, B, k) => { q.fillStyle = k; q.beginPath(); q.roundRect(X, Y, Math.max(0, A), B, Math.min(B, A) / 2); q.fill(); }; r(x - 2, y - 2, w + 4, h + 4, '#0d1626e0'); r(x, y, w, h, '#3b4763'); if (u > .01) r(x, y, w * clamp(u, 0, 1), h, col); }); },
    panel(q, x, y, w, h) { q.fillStyle = '#0d1626e8'; q.beginPath(); q.roundRect(x, y, w, h, 9); q.fill(); q.strokeStyle = '#ffffff3a'; q.lineWidth = 1; q.stroke(); },
    group(draw) {  // 여러 조각으로 그린 한 덩어리 캐릭터: 두께를 가운데로 모아 둥글게 붙임
      flush(); if (!E) stage('plain', [.1, .12, .2, 1]); const keep = G0; G0 = []; draw(); const a = G0; G0 = keep; if (!a.length) return; let x0 = 999, x1 = -99, b = -99; for (const p of a) { b = Math.max(b, p.b); x0 = Math.min(x0, p.x ?? p.x0); x1 = Math.max(x1, p.x ?? p.x1); }
      const z0 = (E.ground ? Math.max(E.groupAir ? 0 : feet(b), E.deep ? -2600 : 0) : 6) + front; a.forEach((p, i) => { const e = i * .07, f = far(z0);
        if (p.t === 'd') { const r = p.r * f; ballAt(px(p.x, z0), py(p.y, z0), z0 + e * f, r, p.k, { m: 4 }); } else if (p.t === 'l') { const r = Math.max(.5, p.w / 2) * f; rod(px(p.x0, z0), py(p.y0, z0), z0 + e, px(p.x1, z0), py(p.y1, z0), z0 + e, r, p.k); } else { const m = Math.min(p.w, p.h), t = clamp(m, 1, 12) * .8 + (p.w * p.h < 26 ? 5 : 2) + e * 2; put(px(p.x + p.w / 2, z0), py(p.y + p.h / 2, z0), z0, p.w / 2 * f, p.h / 2 * f, t / 2 * f, m * .3, Math.min(m, t) * .25, p.k, { m: 4 }); } });
    },
    scene(name, draw) {
      if (SCENE[name]) return stage(name); if (E && E.name === name) return; stage('plain', [.06, .05, .13, 1], name, draw);
    },
    bg(n) { stage('side-' + n); }, floor(n) { stage('top-' + n); }, shady(n) { stage('board-' + n); },
    sky() {}, fans() {},

    kid(x, y, k, T, f = -1, o = {}) {  // 입체 선수. y는 발이 닿는 높이, 키는 15.5k
      const z0 = (E.ground ? feet(y) : Math.max(0, peek(x, y - 6 * k)) + 2.5 * k) + front, F = far(z0), X = px(x, z0), Y = py(y, z0), q = k * F, P = (a, b, d) => [X + a * q, Y - b * q, z0 + d * q], limb = (a, b, r, col) => rod(...a, ...b, r * q, col), s = f < 0 ? 0 : f ? 1 : -1, fr = o.front ? 1 : -1, legs = o.legs || '#f4f6fa';
      for (const i of [-1, 1]) { const sw = s * i, hip = P(i * 1.25, 4.6, 0), ft = P(i * 1.45 + 0, .9 + Math.max(0, sw) * 1.1, fr * sw * 2.4 * (s ? 1 : 0)), kn = P(i * 1.45, 2.7 + Math.max(0, sw) * .6, fr * (.35 + Math.max(0, sw) * 1.6)); limb(hip, kn, 1.05, legs); limb(kn, ft, .92, legs); egg(ft[0], ft[1] + .25 * q, ft[2] + fr * .45 * q, 1.05 * q, .7 * q, 1.5 * q, '#2b2f3d', { m: 4 }); }
      egg(...P(0, 5.1, 0), 2.35 * q, 1.5 * q, 1.7 * q, T.dark); const b = P(0, 7.4, 0); put(b[0], b[1], b[2], 2.75 * q, 2.75 * q, 1.85 * q, 1.9 * q, 1.5 * q, T.main);
      for (const i of [-1, 1]) { const sh = P(i * 2.75, 8.9, 0), up = o.arms === 'up', el = up ? P(i * 3.9, 11.2, .2 * fr) : P(i * 3.9, 6.9, -fr * s * i * .9), ha = up ? P(i * 4, 14.2, .5 * fr) : P(i * 3.9, 5.1 + (s ? .9 : 0), fr * (.9 - s * i * 1.9)); limb(sh, el, .98, T.deep || T.main); limb(el, ha, .8, o.glove ? T.deep || T.main : SKIN); ballAt(...ha, (o.glove ? 1.35 : .95) * q, o.glove || SKIN, { m: o.glove ? 4 : 0 }); }
      head(P, q, fr, o.cap || HAIR, 0);
    },
    side(x, y, k, T, ph, o = {}) {  // 오른쪽으로 달리는 선수
      const z0 = (E.ground ? feet(y) : 2.5 * k) + front, F = far(z0), X = px(x, z0), Y = py(y, z0), q = k * F, P = (a, b, d) => [X + a * q, Y - b * q, z0 + d * q], limb = (a, b, r, col) => rod(...a, ...b, r * q, col), run = ph != null, ln = (o.lean || 0) * .45;
      for (const s of [-1, 1]) { const a = run ? Math.sin(ph) * s : 0, b = run ? Math.cos(ph) * s : 0, lift = Math.max(0, b) * 2.5, hip = P(0, 5, s * 1.1), kn = P(a * 2.5 + .7, 2.9 + lift * .5, s * 1.15), ft = P(a * 4.1 - (lift ? .7 : 0), .8 + lift, s * 1.15); limb(hip, kn, 1.15, '#f4f6fa'); limb(kn, ft, .85, SKIN); egg(ft[0] + .5 * q, ft[1] + .2 * q, ft[2], 1.45 * q, .7 * q, .9 * q, '#2b2f3d', { m: 4 }); const sh = P(ln, 9.1, s * 2.2), el = o.joy ? P(ln + 1, 11.4, s * 3) : P(ln - a * 2, 7.2, s * 2.7), ha = o.joy ? P(ln + 1.6, 14, s * 3) : P(ln - a * 2 + 1.9, 6.9 - a * 1.2, s * 2.3); limb(sh, el, .95, T.deep || T.main); limb(el, ha, .78, SKIN); ballAt(...ha, .95 * q, SKIN); }
      limb(P(0, 5.5, 0), P(ln, 8.7, 0), 2.1, T.main); egg(...P(0, 5, 0), 2.1 * q, 1.35 * q, 2 * q, T.dark); head((a, b, d) => P(ln * 1.3 + d, b, -a), q, 1, o.cap || HAIR, 1);
    },
    boxer(x, y, k, T, o) {
      const fr = o.front ? 1 : -1, z0 = feet(Math.min(y, 236)) + (o.front ? 0 : 20), F = far(z0), X = px(x, z0), Y = py(y + (o.down ? 2 * k : 0), z0), q = k * F, P = (a, b, d) => [X + a * q, Y - b * q, z0 + d * q], limb = (a, b, r, col) => rod(...a, ...b, r * q, col);
      for (const s of [-1, 1]) { if (o.down) { limb(P(s * 1.6, 3, 0), P(s * 7, 1, 2), 1.15, SKIN); egg(...P(s * 7.6, 1, 2.4), 1.3 * q, 1.2 * q, 1.5 * q, '#fff'); } else { limb(P(s * 1.7, 5, 0), P(s * 2.2, 1, fr * (s > 0 ? 1.2 : -.8)), 1.2, SKIN); egg(...P(s * 2.2, .8, fr * (s > 0 ? 1.8 : -.2)), 1.25 * q, 1 * q, 1.6 * q, '#fff', { m: 4 }); } }
      const dy = o.down ? -1.5 : 0; egg(...P(0, 5.2 + dy, 0), 3.1 * q, 1.9 * q, 2.2 * q, T.deep, { m: 4 }); const b = P(0, 9 + dy, 0); put(b[0], b[1], b[2], 3.2 * q, 3 * q, 2.1 * q, 2.2 * q, 1.7 * q, T.main);
      head((a, b2, d) => P(a, b2 + 1.9 + dy, d), q, fr, T.deep, 0, o.dizzy); egg(...P(0, 15.6 + dy, -fr * .25), 3.55 * q, 2.9 * q, 3.2 * q, T.deep, { m: 4 });
      for (const [s, g] of [[-1, o.gl], [1, o.gr]]) { const big = o.big === s, z = fr * (big ? 12 : 6) * q * .5 + (o.front ? 0 : -big * 10), gx = px(g[0], z0), gy = py(g[1], z0), sh = P(s * 3, 10.6 + dy, 0), r = (big ? 2.9 : 2.1) * q; rod(...sh, (sh[0] + gx) / 2 + s * 1.2 * q, (sh[1] + gy) / 2 + q, z0 + z * .5, 1 * q, SKIN); rod((sh[0] + gx) / 2 + s * 1.2 * q, (sh[1] + gy) / 2 + q, z0 + z * .5, gx, gy, z0 + z, .95 * q, SKIN); ballAt(gx, gy, z0 + z, r, o.hot === s ? '#ff2a1a' : o.glove, { m: o.hot === s ? 3 : 4 }); ballAt(gx + s * r * -.55, gy - r * .3, z0 + z + r * .35, r * .42, o.hot === s ? '#ffd84a' : o.glove, { m: 4 }); }
    },
  };
  const HOLE = new Set(['#1c3f8f', '#1a0f0c'].map(rgba)), SKIN = '#f5bd8c', HAIR = '#3a2620';
  function head(P, q, fr, hair, prof, dizzy) {
    egg(...P(0, 12.4, 0), 3 * q, 2.85 * q, 2.85 * q, SKIN); egg(...P(0, 13.5, -fr * .55), 3.2 * q, 2.25 * q, 3 * q, hair); if (fr < 0) egg(...P(0, 12.3, 1), 2.85 * q, 2.5 * q, 2.3 * q, hair);
    for (const s of [-1, 1]) ballAt(...P(s * 2.95, 12.1, -fr * .1), .62 * q, SKIN);
    if (fr > 0) { for (const s of [-1, 1]) { egg(...P(s * 1.15, 12.05, 2.62), .42 * q, (dizzy ? .16 : .62) * q, .28 * q, '#20222c', { m: 4 }); ballAt(...P(s * 1.15 + .15, 12.3, 2.86), .15 * q, '#fff', { m: 3 }); egg(...P(s * 1.9, 11.1, 2.15), .5 * q, .32 * q, .3 * q, '#f29a86'); } egg(...P(0, 10.95, 2.6), (dizzy ? .5 : .62) * q, (dizzy ? .5 : .2) * q, .2 * q, '#a34a32'); }
  }
  function solid(x, y, w, h, k, s) {
    const m = Math.min(w, h), clear = k[3] < .99, full = w >= 300; if (clear && full && h > 190 && !L.spr.n && L.hi.n < 8) { E.dim = k; return; }
    if (clear && full && h > 190) { const z = 26; put(160, 130, z, 240, 170, .2, 1, .1, k, { lo: true, m: 3 }); return; }
    if (E.name === 'craft' && clear && s && s.startsWith('rgba(6,')) { const z = 15.4, f = far(z); put(px(x + w / 2, z), py(y + h / 2, z), 7.6, w / 2 * f, h / 2 * f, 7.8, .1, .05, [.015, .02, .06, k[3]], { m: 3 }); return; }
    if (full && h >= 190) { if (!E.back) { E.back = k; } return; }
    if (E.ground && full && !clear && y > 140 && y + h >= 232 && !E.deep && h >= 20) { const wet = k[2] > k[0] * 1.6 && k[2] > .5; E = { ...E, g: y }; box(160, y + 40, -30, 900, 80, 300, k, { r: 0, b: 0, m: wet ? 2 : 1 }); return; }
    if (E.ground && !E.noLay && y >= (E.deep ? E.y0 : E.g) - .5 && !E.groupAir) return lay(x, y, w, h, k);
    const z00 = under(x, y, w, h), l = last; if (clear && z00 > 1.5 && m <= 5 && (k[0] > .95 || k[0] < .05)) return;
    if (l && !clear && Math.abs(l.x - x) < .6 && Math.abs(l.y - y) < .6 && ((Math.abs(l.w - w) < 1.1 && h <= 4) || (Math.abs(l.h - h) < 1.1 && w <= 5)) && l.h * l.w > w * h * 1.9) return;  // 2D에서 빛나는 모서리로 그은 줄은 진짜 빛이 대신함
    const lift = E.feetAll ? feet(y + h) : base(y + h); order += .01; let t, R, b, lo = false; const col = y + h >= 236 && w > 2 && h > 24, sz = full ? 0 : col && E.ground ? 60 : 0;
    if (clear) { t = .25; R = Math.min(3, m / 2); b = .1; } else if (full && !E.ground) { t = .3; R = 0; b = 0; lo = true; } else if (w <= 4.5 && h > 10 && (w * 5 < h)) { t = col ? 50 : Math.max(3, w * (w > 3 ? 3.5 : 1)); R = w * .3; b = w * .2; lo = w > 3; } else if (m <= 2) { t = E.name.startsWith('top') ? 3 : .9; R = 0; b = 0; lo = true; } else if (m <= 4.5 && z00 > 1.5) { t = .8; R = m * .25; b = .25; } else if (m < 42) { t = sz || clamp(m * .42, 2, 8); R = Math.min(5, m * .24); b = Math.min(2, m * .16, t * .45); } else { t = sz || 3; R = 5; b = 1.2; }
    const z0 = Math.max(z00, lift) + (order % .6) * .3 + front, z = z0 + (sz || (t > 20 ? 8 : t)), f = far(z); put(px(x + w / 2, z), py(y + h / 2, z), z - t / 2, w / 2 * f, h / 2 * f, t / 2, R, b, k, { lo, m: clear ? 3 : 4 }); if (!clear) { if (m > 2) raise(x, y, w, h, z); last = m > 4 ? { x, y, w, h } : last; }
  }
  function round(x, y, r, k) {
    const clear = k[3] < .99, z0 = Math.max(under(x - r, y - r, r * 2, r * 2), E.feetAll ? feet(y + r) : base(y + r)) + front; if (clear && r < 4 && z0 > 1) return;
    const hole = HOLE.has(k), coin = !c.puff && (r > 15 || hole || (T.coin && r > 4)), t = coin ? (hole ? .5 : r > 15 ? 2.6 : 4.5) : r, z = coin ? z0 + t : z0 + r * (c.puff ? .2 : .8), f = far(z); coin ? put(px(x, z), py(y, z), z - t / 2, r * f, r * f, t / 2, r * f, Math.min(r * .25, t * .45), k, { m: clear ? 3 : 4 }) : egg(px(x, z), py(y, z), z, r * f, r * f, r * f * (c.puff ? .6 : 1), k, { m: c.puff ? 0 : 4 }); if (!clear && !c.puff) raise(x - r * .7, y - r * .7, r * 1.4, r * 1.4, coin ? z : z + r * .6);
  }
  function stick(x0, y0, x1, y1, w, k) {
    const r = Math.max(.45, w / 2); if (E.deep && Math.min(y0, y1) > cam.y + 6 && !E.noLay) { const g = E.g - 1, a = Math.max(E.zmin, zOn(y0, g)), b = Math.max(E.zmin, zOn(y1, g)); return rod(px(x0, a), g, a, px(x1, b), g, b, r * far((a + b) / 2) * .8, k); }
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8)); let z0 = base(Math.max(y0, y1)); for (let i = 0; i <= n; i++) z0 = Math.max(z0, peek(mix(x0, x1, i / n), mix(y0, y1, i / n))); const z = z0 + r * .7 + front, f = far(z); rod(px(x0, z), py(y0, z), z, px(x1, z), py(y1, z), z, r * f, k, { m: 4 }); for (let i = 0; i <= n; i++) raise(mix(x0, x1, i / n) - r, mix(y0, y1, i / n) - r, w, w, z + r * .7);
  }

  /* ───── 무대 ───── */
  const LOOK = {  // 하늘 네 색, 햇빛 방향과 색, 위·아래 빛, 안개
    sky: { sky: ['#2f8fe6', '#63b4f2', '#a5d8f8', '#dff2fb'], sun: [-.45, .78, .5], c: [1, .93, .78], a: [.5, .6, .74], b: [.3, .33, .26], g: ['#58b946', '#4aa83b'], m: 1 },
    night: { sky: ['#070b26', '#131b4a', '#27357a', '#4a5aa8'], sun: [.4, .75, .55], c: [.5, .58, .9], a: [.3, .34, .6], b: [.16, .17, .28], g: ['#2c6b4c', '#245c41'], m: 1, star: 1, moon: 1 },
    sea: { sky: ['#2b8fe0', '#6cc0f2', '#b4e4f8', '#eaf8fb'], sun: [-.35, .75, .55], c: [1, .95, .82], a: [.52, .64, .78], b: [.28, .4, .46], g: ['#1f86c4', '#1f86c4'], m: 2 },
    snow: { sky: ['#6aa6da', '#98c6ea', '#c9e3f4', '#f0f8fd'], sun: [-.5, .7, .5], c: [.95, .9, .82], a: [.56, .64, .78], b: [.42, .48, .56], g: ['#f2f8fd', '#e2eef8'], m: 6 },
    court: { sky: ['#1b1738', '#2a2350', '#3a2f6b', '#4b3c86'], sun: [-.3, .85, .55], c: [1, .94, .85], a: [.48, .46, .6], b: [.34, .28, .26], g: ['#d79a58', '#cf9150'], m: 5 },
    room: { sky: ['#f3dcae', '#ecd09a', '#e6c68c', '#dfbb7e'], sun: [-.5, .7, .62], c: [1, .92, .78], a: [.56, .5, .46], b: [.36, .28, .22], g: ['#b0703e', '#a56737'], m: 5 },
    space: { sky: ['#05061a', '#0c0f30', '#1c1a4c', '#3a2a6e'], sun: [.5, .7, .55], c: [.95, .9, 1], a: [.34, .32, .56], b: [.2, .16, .3], g: ['#6d6a90', '#625f84'], m: 1, star: 1.3 },
    sunset: { sky: ['#3d2c78', '#a0467e', '#f0765a', '#ffc46a'], sun: [.55, .5, .6], c: [1.15, .72, .42], a: [.5, .42, .6], b: [.34, .22, .26], g: ['#8f6a3c', '#835f35'], m: 1, low: 1 },
    desert: { sky: ['#3f9fe0', '#7cc6ea', '#c6e4d8', '#fbe6b0'], sun: [-.4, .8, .45], c: [1.1, .95, .7], a: [.5, .54, .6], b: [.42, .34, .2], g: ['#ecc070', '#e4b562'], m: 1 },
    city: { sky: ['#3f7fd0', '#78aee6', '#b0d3f2', '#e4f0fa'], sun: [-.5, .75, .5], c: [1, .93, .8], a: [.5, .57, .68], b: [.3, .31, .34], g: ['#737a8a', '#6b7282'], m: 1 },
  };
  const crowd = (x0, x1, y, z, rows, colr, step = 9, up = 8, back = 10, sc = 1) => { for (let r = 0; r < rows; r++) { box((x0 + x1) / 2, y - r * up + 6 * sc, z - r * back, x1 - x0, 12 * sc, back, '#3d4666', { r: 0 }); for (let x = x0 + step * .5; x < x1; x += step) { if (seed() < .12) continue; const X = x + seed() * 2 * sc, Y = y - r * up - 3.4 * sc - seed() * sc, k = colr[seed() * colr.length | 0]; egg(X, Y, z - r * back + 2, 2.9 * sc, 3.6 * sc, 2.2 * sc, k); ballAt(X, Y - 5 * sc, z - r * back + 2, 2.1 * sc, ['#f5bd8c', '#e0a070', '#f2c9a0'][seed() * 3 | 0]); } } }, TEAM = ['#ff7a1a', '#ffffff', '#ffd84a', '#3b6fe0', '#e8483a', '#37b06a'];
  const tree = (x, y, z, s, kind) => { if (kind === 'pine') { rod(x, y, z, x, y - 8 * s, z, 1.6 * s, '#7a5230'); for (let i = 0; i < 4; i++) { coinV(x, y - (8 + i * 6.5) * s, z, (11 - i * 2.5) * s, 6.5 * s, ['#2c7a4b', '#318553', '#37905b', '#3c9a62'][i]); coinV(x, y - (11.4 + i * 6.5) * s, z, (8.4 - i * 2.2) * s, 1.6 * s, '#f6fbff'); } } else { rod(x, y, z, x, y - 13 * s, z, 1.9 * s, '#8a5a34'); const k = kind || ['#3f9a3c', '#4dab45', '#57b94e']; ballAt(x, y - 20 * s, z, 9 * s, k[0]); ballAt(x - 6 * s, y - 16 * s, z + 2, 6.4 * s, k[1]); ballAt(x + 6 * s, y - 17 * s, z + 2, 6.8 * s, k[1]); ballAt(x + 1 * s, y - 25 * s, z + 2, 6 * s, k[2]); } };
  const cloud = (x, y, z, s, col = '#ffffff') => { for (const [a, b, r] of [[-15, 3, 9], [-4, -3, 13], [10, -1, 11], [21, 4, 8]]) ballAt(x + a * s, y + b * s, z, r * s, col, { m: 0 }); };
  const lawn = (g, L0, m, z1, z0, n, wide = 1600) => { const d = (z1 - z0) / n; for (let i = 0; i < n; i++) box(160, g + 30, z0 + (i + .5) * d, wide, 60, d, L0[i % 2], { r: 0, b: 0, m }); };
  const ENV = { plain: { name: 'plain', eye: [160, 96], D: 470, look: 'night', ground: false } }, SCENE = {};
  for (const n in LOOK) {
    const K = LOOK[n];
    SCENE['side-' + n] = { eye: [160, 72], D: 430, g: 200, ground: true, look: n, build() {
      const g = 200; lawn(g, K.g, K.m, 150, -330, 8);
      if (n === 'sky' || n === 'sunset' || n === 'night') {
        const hills = { sky: ['#6fc06a', '#86cf7c', '#5db35c'], sunset: ['#6a3f5c', '#7c4a62', '#5a3552'], night: ['#1d3a5a', '#24466a', '#183050'] }[n]; [[-130, 130, 70], [40, 160, 58], [250, 150, 76], [420, 130, 64], [-280, 150, 80], [560, 160, 74]].forEach(([x, a, b], i) => dome(x, g + 14, -400 - i % 2 * 60, a, b, 90, hills[i % 3]));
        const leaf = n === 'sky' ? null : n === 'sunset' ? ['#c2572e', '#d6703a', '#e08a45'] : ['#1f5a4a', '#276a55', '#2f7a60']; for (const [x, z, s] of [[-60, -210, 1.3], [-10, -290, 1.1], [30, -190, 1], [290, -200, 1.15], [340, -280, 1.25], [390, -180, 1.4], [150, -310, .9], [220, -305, 1]]) tree(x, g, z, s, leaf);
        for (let i = 0; i < 46; i++) { const x = -120 + seed() * 560, z = -170 + seed() * 260; if (Math.abs(z) < 16) continue; if (i % 3) { for (const d of [-1, 0, 1]) rod(x + d * 1.4, g, z, x + d * 2.4, g - 4 - seed() * 2, z, .6, n === 'night' ? '#2f8a5c' : n === 'sunset' ? '#a88a48' : '#3f9a35'); } else { rod(x, g, z, x, g - 4, z, .5, '#3a8a34'); ballAt(x, g - 5, z, 1.7, ['#ffffff', '#ffd84a', '#ff7a9a', '#c58af0'][i % 4]); } }
        if (n === 'night') for (const x of [-20, 340]) { rod(x, g, -120, x, g - 46, -120, 1.6, '#39404f'); ballAt(x, g - 50, -120, 6, '#ffe9a0', { m: 3 }); } else for (const [x, y, s] of [[-20, 18, 1.5], [170, -14, 1.9], [330, 26, 1.5], [480, -20, 1.8]]) cloud(x, y, -430, s, n === 'sunset' ? '#ffc9a0' : '#ffffff');
      } else if (n === 'sea') { for (const [x, z, s] of [[-40, -270, 1.2], [360, -300, 1.5]]) { dome(x, g + 4, z, 52 * s, 12 * s, 30, '#f0d9a0'); rod(x, g - 6, z, x + 8 * s, g - 40 * s, z, 2.4 * s, '#a0713f'); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; rod(x + 8 * s, g - 41 * s, z, x + 8 * s + Math.cos(a) * 20 * s, g - 38 * s + 5, z + Math.sin(a) * 14, 2.3 * s, '#3fa04a'); } } for (const [x, y, s] of [[0, 20, 1.5], [180, -10, 2], [350, 24, 1.6]]) cloud(x, y, -430, s); dome(200, g, -520, 120, 46, 40, '#7fb8c8'); }
      else if (n === 'snow') { for (const [x, a, b] of [[-120, 150, 120], [80, 140, 90], [280, 160, 130], [470, 140, 100]]) { for (let i = 0; i < 7; i++) coinV(x, g - b * i / 7, -470, a * (1 - i / 7.4), b / 6, i > 3 ? '#ffffff' : ['#8aa6c8', '#9ab4d2'][i % 2]); } for (const [x, z, s] of [[-50, -200, 1.4], [0, -280, 1.2], [44, -170, 1], [300, -190, 1.2], [350, -270, 1.5], [395, -170, 1.5], [180, -310, 1]]) tree(x, g, z, s, 'pine'); for (let i = 0; i < 12; i++) dome(-80 + seed() * 480, g + 1, -150 + seed() * 220, 8 + seed() * 12, 3, 8, '#ffffff'); }
      else if (n === 'desert') { for (const [x, a, b] of [[-60, 190, 34], [220, 230, 42], [460, 200, 36]]) dome(x, g + 8, -420, a, b, 90, '#e2b25e'); for (const [x, s] of [[60, 1], [300, 1.5]]) for (let i = 0; i < 9; i++) box(x, g - 5 * s - i * 9 * s, -350, (104 - i * 11.5) * s, 9.4 * s, (104 - i * 11.5) * s, i % 2 ? '#dca455' : '#e5b062', { r: 0, b: 0 }); for (const [x, z, s] of [[-30, -150, 1.2], [24, -230, 1], [330, -170, 1.3], [380, -240, 1]]) { rod(x, g, z, x, g - 34 * s, z, 4.6 * s, '#3f9a52'); rod(x - 11 * s, g - 14 * s, z, x - 11 * s, g - 24 * s, z, 3.2 * s, '#3f9a52'); rod(x, g - 14 * s, z, x - 11 * s, g - 14 * s, z, 3 * s, '#3f9a52'); rod(x + 11 * s, g - 18 * s, z, x + 11 * s, g - 30 * s, z, 3 * s, '#48a65b'); rod(x, g - 18 * s, z, x + 11 * s, g - 18 * s, z, 2.8 * s, '#48a65b'); } for (let i = 0; i < 16; i++) egg(-80 + seed() * 480, g, -160 + seed() * 240, 3 + seed() * 4, 2.4, 3.4, '#b98a4c'); }
      else if (n === 'city') { const P = ['#5b7fc4', '#7a95d2', '#c98a6a', '#8fa3c0', '#b8a07a', '#6c86a8']; for (let r = 0; r < 2; r++) for (let i = 0; i < 13; i++) { const w = 40 + seed() * 16, h = 60 + seed() * (r ? 130 : 70), x = -150 + i * 52 + r * 24, z = -250 - r * 110; box(x, g - h / 2, z, w, h, 50, P[(i * 3 + r) % 6], { r: 1, b: 1 }); box(x, g - h - 2, z, w * .5, 6, 20, '#59606f', { r: 1, b: 1 }); for (let y = g - h + 9; y < g - 12; y += 13) for (let a = -w / 2 + 7; a < w / 2 - 4; a += 10) box(x + a, y, z + 25.3, 5, 7, .8, seed() < .3 ? '#ffe9a0' : '#cfe6fa', { r: 0, b: 0, m: seed() < .3 ? 3 : 4 }); } box(160, g - 1, -150, 1600, 4, 60, '#a9b0bd', { r: 0, b: 0 }); for (const x of [-40, 60, 260, 360]) { rod(x, g - 3, -130, x, g - 50, -130, 1.4, '#3a4152'); ballAt(x, g - 52, -130, 4.5, '#fff6c8', { m: 3 }); } for (const x of [10, 310, 160]) tree(x, g - 2, -140, .95); for (let x = -200; x < 520; x += 40) box(x, g - .3, 70, 20, .8, 3, '#f4f6fa', { r: 0, b: 0 }); for (const [x, y, s] of [[0, 4, 1.5], [300, -6, 1.8]]) cloud(x, y, -520, s); }
      else if (n === 'court') { crowd(-170, 490, g - 34, -230, 8, TEAM, 11, 12, 15, 1.25); box(160, g - 15, -212, 700, 32, 6, '#2b57c8', { r: 1, b: 1, m: 4 }); box(160, g - 29, -210, 700, 3, 8, '#fff', { r: 0 }); for (const x of [0, 107, 213, 320]) box(x, -52, -260, 60, 9, 24, '#fff8dc', { r: 2, m: 3 }); for (const z of [-90, 60]) box(160, g - .4, z, 900, 1, 2.4, '#fff', { r: 0, b: 0 }); }
      else if (n === 'room') { box(160, 60, -190, 900, 300, 10, '#eccf98', { r: 0, b: 0, m: 6 }); box(160, g - 7, -180, 900, 15, 8, '#8d5527', { r: 1, b: 1 }); for (let x = -140; x < 480; x += 44) box(x, 60, -184, 3, 260, 1.5, '#dcb878', { r: 0, b: 0 }); box(250, 76, -182, 96, 78, 6, '#8d5527', { r: 2 }); box(250, 76, -179, 86, 68, 3, '#9ad4f6', { r: 1, m: 3 }); box(250, 76, -177, 4, 68, 4, '#8d5527'); box(250, 76, -177, 86, 4, 4, '#8d5527'); box(50, g - 46, -165, 86, 92, 26, '#9a6334', { r: 2 }); for (let r = 0; r < 3; r++) { box(50, g - 74 + r * 28, -151, 76, 22, 3, '#5e3a1e', { r: 0, b: 0 }); for (let i = 0; i < 9; i++) { const h = 13 + seed() * 7; box(18 + i * 8, g - 64 + r * 28 - h / 2, -147, 6, h, 9, ['#e8483a', '#3b6fe0', '#ffd84a', '#37b06a', '#b04fd0', '#ff7a1a'][(i * 5 + r) % 6], { r: 1, b: .6 }); } } coinV(160, g - .4, -10, 150, 1.6, '#d8604e'); coinV(160, g - .8, -10, 128, 1.6, '#f0d9a8'); }
      else { for (const [x, y, z, r, k] of [[40, 30, -520, 52, '#7a5ad0'], [300, 10, -600, 34, '#e08a5a'], [250, 70, -560, 12, '#8fd8f0']]) ballAt(x, y, z, r, k, { m: 1 }); put(40, 30, -520, 84, 84, 1.2, 84, .6, '#c9a2f0', { q: [.62, .2, 0, .76] }); for (let i = 0; i < 22; i++) { const x = -120 + seed() * 560, z = -250 + seed() * 340, r = 6 + seed() * 14; coinV(x, g - .3, z, r, 1.4, '#565377'); coinV(x, g - .6, z, r * .78, 1.4, '#4b4869'); } for (let i = 0; i < 10; i++) dome(-60 + seed() * 440, g, -260 + seed() * 120, 9 + seed() * 16, 9 + seed() * 12, 10, '#5d5a80', { m: 1 }); }
    } };
    SCENE['top-' + n] = { eye: [160, 226], D: 450, ground: false, look: n, build() {
      if (n === 'sea') { box(160, 120, -11, 460, 360, 20, K.g[0], { r: 0, b: 0, m: 2 }); return; }
      for (let y = -2; y < 17; y++) for (let x = -3; x < 23; x++) box(x * 16 + 8, y * 16 + 8, -5, 16, 16, 10, K.g[(x + y) & 1], { r: 0, b: 0, m: K.m });
      if (K.m === 1 && n !== 'city' && n !== 'space') for (let i = 0; i < 60; i++) { const x = seed() * 320, y = 24 + seed() * 214, k = tone(K.g[1], .82); for (const d of [-1, 0, 1]) rod(x + d * 1.2, y, 0, x + d * 2, y - 1.5, 2.6, .45, k); } else if (n === 'space') for (let i = 0; i < 14; i++) put(seed() * 320, 30 + seed() * 200, 0, 7, 7, .4, 7, .2, '#54517a');
    } };
    const felt = { sky: '#2f7f4a', night: '#27306e', sea: '#1c6a90', snow: '#7fa6cc', court: '#8a5a34', room: '#8f5a34', space: '#372c66', sunset: '#8a4658', desert: '#b0803e', city: '#4a5570' }[n];
    SCENE['board-' + n] = { eye: [160, 214], D: 470, ground: false, look: { ...K, sky: K.sky, a: [.5, .52, .6], b: [.34, .33, .36], c: [1, .95, .86], sun: [-.38, .52, .76] }, build() { box(160, 130, -7, 352, 262, 14, felt, { r: 10, b: 3, m: n === 'room' || n === 'court' || n === 'desert' ? 5 : 7 }); } };
  }
  SCENE.craft = { eye: [160, 84], D: 430, ground: false, look: { ...LOOK.sky, sun: [-.4, .62, .68] }, build() { box(160, 120, -3, 420, 320, 2, '#5f9fd8', { r: 0, b: 0, m: 0 }); } };

  /* 종목마다 따로 지은 경기장 */
  const at = (x, y) => { const z = zOn(y); return [px(x, z), z, far(z)]; }, turf = ['#55b345', '#49a23b'];
  const field = (g, z1, z0, n, a = turf, m = 1) => lawn(g, a, m, z1, z0, n, 5200);
  Object.assign(SCENE, {
    archery: { eye: [160, 96], D: 430, g: 236, ground: true, noLay: true, groupAir: true, look: 'sky', wide: 420, build() {
      field(236, 200, -900, 14); const z = -330, f = far(z), T = (x, y, r, d, k) => put(px(x, z), py(y, z), z - 4 + d, r * f, r * f, 2, r * f, 1, k, { m: 4 }); for (const s of [-1, 1]) rod(px(160 + s * 34, z), py(50, z), z - 24, px(160 + s * 50, z), 236, z - 4, 5, '#9a6334'); rod(px(160, z), py(50, z), z - 26, px(160, z), 236, z - 110, 5, '#85532a'); box(px(160, z), py(104, z), z - 14, 112 * f, 112 * f, 20, '#d2a05c', { r: 10, b: 4, m: 5 });
      ['#ffffff', '#2b2f3d', '#35a0e0', '#e8402f', '#ffd84a'].forEach((k, i) => { T(160, 104, 50 - i * 10, i * .8, k); if (i) T(160, 104, 50 - i * 10 + .7, i * .8 - .4, i === 1 ? '#9aa0ac' : '#3a3f4c'); }); T(160, 104, 1.4, 4.4, '#2b2f3d'); for (const s of [-1, 1]) crowd(160 + s * 620 - 330, 160 + s * 620 + 330, 150, -720, 6, TEAM, 22, 22, 30, 2.5); for (let x = -900; x < 1300; x += 150) tree(x, 236, -880, 4.6); for (const [x, y] of [[-200, -60], [300, -140], [620, -40]]) cloud(x, y, -900, 3.4);
    } },
    soccer: { eye: [160, 66], D: 430, g: 206, ground: true, deep: true, y0: 106, zmin: -560, groupAir: false, look: 'night', wide: 760, far: 1, build() {
      field(206, 200, -1000, 15, ['#4fae42', '#429a37']); const W2 = (x0, y0, x1, y1, r, k = '#fff') => { const [a, z, f] = at(x0, y0), [b, z2] = at(x1, y1); rod(a, 205.6, z, b, 205.6, z2, r, k); }; W2(18, 168, 303, 168, 2.2); W2(44, 125, 18, 168, 2.2); W2(276, 125, 302, 168, 2.2); W2(-60, 125, 380, 125, 2.4);
      const z = zOn(125), f = far(z), P = (x, y) => [px(x, z), py(y, z)], post = (a, b, c2, d) => rod(...P(a, b), z, ...P(c2, d), z, 2.3 * f, '#ffffff', { m: 4 }); post(72, 125, 72, 58); post(248, 125, 248, 58); post(72, 58, 248, 58); for (let x = 72; x <= 248; x += 8) { rod(...P(x, 58), z, ...P(x, 66), z - 60, .7, '#dfe6f2'); rod(...P(x, 66), z - 60, px(x, z), 206, z - 90, .7, '#dfe6f2'); } for (let i = 0; i < 9; i++) { const u = i / 8; rod(...P(72, 62), z - 30, px(72, z), 206, z - 90, .7, '#dfe6f2'); const y = mix(py(66, z), 206, u), zz = z - 60 - 30 * u; rod(px(72, z), y, zz, px(248, z), y, zz, .7, '#dfe6f2'); }
      ['#ff7a1a', '#3b6fe0', '#e8483a', '#37b06a', '#ffd84a', '#ff7a1a', '#3b6fe0', '#e8483a'].forEach((k, i) => box(-500 + i * 190, 190, -770, 182, 36, 6, k, { r: 3, m: 4 })); crowd(-700, 1020, 130, -820, 9, TEAM, 19, 20, 26, 2.2); for (const x of [-420, 740]) { rod(x, 200, -900, x, -330, -900, 8, '#9aa3af'); box(x, -350, -890, 150, 60, 10, '#fffbe8', { m: 3 }); }
    } },
    bowling: { eye: [160, 62], D: 430, g: 230, ground: true, deep: true, y0: 74, zmin: -2000, look: 'court', wide: 520, far: 1, build() {
      const hw = 70, z1 = 220, z0 = -1900, mid = (z1 + z0) / 2, d = z1 - z0; box(160, 262, mid, 2400, 60, d, '#33284f', { r: 0, b: 0 }); for (const s of [-2, -1, 0, 1, 2]) { const x = 160 + s * 2.9 * hw; box(x, 236, mid, hw * 2, 12, d, '#e0aa62', { r: 0, b: 0, m: 4 }); for (let i = -3; i <= 3; i++) box(x + i * .285 * hw, 229.9, mid, .9, .4, d, '#c08a46', { r: 0, b: 0 }); for (const e of [-1, 1]) { box(x + e * hw * 1.12, 238, mid, hw * .2, 5, d, '#241f33', { r: 0, b: 0 }); box(x + e * hw * 1.28, 231, mid, hw * .1, 14, d, '#7a72a0', { r: 2, m: 4 }); } for (const i of [-2, -1, 0, 1, 2]) { const z = zOn(62 + 2.4 * 300 / (4 - Math.abs(i) * .35 + 4.5)); box(x + i * .3 * hw, 229.6, z, 5, .6, 42 - Math.abs(i) * 4, '#a3352a', { r: 2 }); } }
      box(160, -130, -1560, 2400, 420, 30, '#3a2c6e', { r: 0, b: 0 }); ['#ff7a1a', '#ffd84a', '#3b6fe0', '#e8483a', '#37b06a'].forEach((k, i) => box(160 + (i - 2) * 203, -40, -1535, 190, 120, 12, k, { r: 8, m: 4 })); for (let i = 0; i < 12; i++) ballAt(-500 + i * 120, -130, -1520, 12, '#fff3c0', { m: 3 });
    } },
    basketball: { eye: [160, 84], D: 430, g: 212, ground: true, noLay: true, groupAir: true, look: 'court', build() {
      lawn(212, ['#d99c5a', '#d99c5a'], 5, 160, -260, 1); crowd(-180, 500, 166, -250, 8, TEAM, 11, 12, 15, 1.25); box(160, 190, -230, 720, 40, 6, '#ff6a1a', { r: 1, m: 4 }); for (const x of [0, 107, 213, 320]) box(x, -30, -270, 60, 9, 24, '#fff8dc', { r: 2, m: 3 }); box(96, 211.6, 0, 3, 1, 260, '#fff', { r: 0 }); box(160, 211.6, 70, 800, 1, 3, '#fff', { r: 0 }); rod(304, 212, -4, 304, 74, -4, 4, '#4a5266'); rod(304, 84, -4, 284, 84, 0, 3, '#4a5266'); box(304, 209, -4, 30, 8, 40, '#2b2f3d', { r: 3 }); box(282, 75, 0, 5, 52, 74, '#f4f8ff', { r: 1, m: 4 }); box(279.4, 82, 0, 1, 20, 28, '#e8402f', { r: .4 });
    } },
    skating: { eye: [160, 84], D: 430, g: 230, ground: true, deep: true, y0: 88, zmin: -2300, look: { ...LOOK.snow, sky: ['#16294a', '#1d3a66', '#2b558f', '#3f78b8'], c: [.95, .97, 1], a: [.55, .62, .78] }, wide: 620, far: 1, build() { box(160, 260, -1100, 6000, 60, 2700, '#dff2fb', { r: 0, b: 0, m: 4 }); for (const s of [-1, 1]) { box(160 + s * 480, 214, -1000, 20, 40, 2500, '#ff6a1a', { r: 2, m: 4 }); } box(160, 190, -2380, 3400, 90, 20, '#3b6fe0', { r: 0 }); crowd(-1300, 1620, 60, -2450, 5, TEAM, 48, 46, 60, 5.4); for (let i = 0; i < 9; i++) box(160, -260, -300 - i * 240, 460, 8, 24, '#fffbe8', { r: 3, m: 3 }); } },
    boxing: { eye: [160, 66], D: 430, g: 214, ground: true, noLay: true, look: 'court', wide: 300, build() {
      box(160, 236, -120, 640, 44, 380, '#e6edf8', { r: 2, m: 6 }); box(160, 244, -120, 660, 40, 400, '#2b57c8', { r: 2 }); coinV(160, 213.6, -70, 90, 1, '#b8ccf0'); for (const [i, k] of [[0, '#e8402f'], [1, '#ffffff'], [2, '#3b6fe0']]) { const y = 124 + i * 26; rod(-130, y, -290, 450, y, -290, 2.6, k, { m: 4 }); for (const s of [-1, 1]) rod(160 + s * 290, y, -290, 160 + s * 290, y, 60, 2.6, k, { m: 4 }); } for (const s of [-1, 1]) { rod(160 + s * 290, 214, -290, 160 + s * 290, 108, -290, 7, s < 0 ? '#3b6fe0' : '#e8402f', { m: 4 }); } crowd(-420, 740, 150, -430, 8, TEAM, 15, 15, 20, 1.7); for (const x of [0, 160, 320]) box(x, -66, -300, 80, 10, 40, '#fff8dc', { r: 3, m: 3 });
    } },
    sprint: { eye: [160, 30], D: 430, g: 228, ground: true, deep: true, y0: 124, zmin: -480, look: 'sky', wide: 420, build() { box(160, 258, -200, 3000, 60, 760, '#cf5a33', { r: 0, b: 0, m: 1 }); box(160, 227.6, 78, 3000, 3, 130, '#55b345', { r: 0, b: 0, m: 1 }); for (let i = 0; i < 5; i++) { const z = zOn(124 + i * 26); box(160, 227.8, z, 3000, 1, 3.2 * far(z), '#fff', { r: 0, b: 0 }); } box(160, 200, -520, 3000, 54, 8, '#eef2f8', { r: 0 }); crowd(-420, 740, 150, -550, 8, TEAM, 17, 18, 24, 2); box(160, -10, -780, 1600, 12, 120, '#f4f7fb', { r: 2 }); for (const [x, y] of [[-100, -70], [280, -110]]) cloud(x, y, -900, 3); } },
    longjump: { eye: [160, 30], D: 430, g: 206, ground: true, deep: true, y0: 130, zmin: -330, look: 'sunset', wide: 420, build() { field(206, 200, -420, 8, ['#6fae45', '#63a03c']); box(160, 186, -410, 3000, 44, 8, '#eef2f8', { r: 0 }); crowd(-420, 740, 146, -440, 8, TEAM, 16, 17, 22, 1.9); } },
    lifting: { eye: [160, 84], D: 430, g: 200, ground: true, noLay: true, look: 'court', build() { lawn(200, ['#cf9d58', '#cf9d58'], 5, 160, -230, 1); for (let x = -140; x < 480; x += 17) rod(x, 200, -210 + (x / 17 & 1) * 6, x, -90, -210 + (x / 17 & 1) * 6, 10, x / 17 & 1 ? '#a3283a' : '#8f2133'); box(160, 204, 0, 214, 9, 110, '#3b4254', { r: 2, m: 4 }); box(160, 200.6, 0, 150, 4, 84, '#566074', { r: 2 }); for (const x of [70, 250]) box(x, -40, -60, 50, 12, 26, '#fff8dc', { r: 3, m: 3 }); } },
    pingpong: { eye: [160, 58], D: 430, g: 276, ground: true, deep: true, noLay: true, groupAir: true, look: 'court', wide: 420, build() { box(160, 306, -500, 3000, 60, 1500, '#b04a34', { r: 0, b: 0, m: 1 }); const t = 206, z0 = zOn(134, t), z1 = zOn(212, t), d = z1 - z0, zc = (z0 + z1) / 2; box(160, t + 5, zc, 232, 10, d, '#2468b8', { r: 2, m: 4 }); for (const s of [-1, 1]) box(160 + s * 113, t - .3, zc, 4, 1, d, '#fff', { r: 0 }); for (const z of [z0 + 2, z1 - 2]) box(160, t - .3, z, 232, 1, 4, '#fff', { r: 0 }); box(160, t - .3, zc, 2, 1, d, '#dfeaf8', { r: 0 }); for (const s of [-1, 1]) for (const z of [z0 + 30, z1 - 40]) rod(160 + s * 90, t + 8, z, 160 + s * 90, 276, z, 5, '#2b2f3d'); box(160, 220, -960, 2400, 110, 10, '#3b4f7c', { r: 0 }); crowd(-640, 960, 120, -1000, 7, TEAM, 24, 25, 32, 2.8); for (const x of [-120, 160, 440]) box(x, -240, -700, 150, 12, 60, '#fff8dc', { r: 3, m: 3 }); } },
    shooting: { ...SCENE['side-sky'], g: 196, groupAir: true, noLay: true },
    blocks: { eye: [160, 130], D: 470, ground: false, look: { ...LOOK.night, sun: [-.4, .6, .7], c: [1, .95, .9], a: [.5, .5, .68], b: [.3, .28, .42] }, build() { box(160, 120, -40, 620, 460, 10, '#33337c', { r: 0, m: 7 }); for (let i = 0; i < 18; i++) { const h = 50 + seed() * 70; box(-10 + i * 20, 250 - h / 2, -24, 18, h, 16, i % 2 ? '#1c1d4e' : '#222459', { r: 1 }); for (let y = 256 - h; y < 236; y += 10) for (const a of [-5, 2]) if (seed() < .6) box(-8 + i * 20 + a, y, -15.5, 3.4, 4.4, .6, '#ffd84a', { r: 0, m: 3 }); } box(160, 130, -3, 104, 204, 4, '#14142c', { r: 0, b: 0 }); for (let x = 120; x < 210; x += 10) box(x, 130, -.9, .5, 200, .4, '#2c2b52', { r: 0, b: 0 }); for (let y = 40; y < 230; y += 10) box(160, y, -.9, 100, .5, .4, '#2c2b52', { r: 0, b: 0 }); for (const s of [-1, 1]) box(160 + s * 54, 130, 3, 7, 212, 14, '#ffb52e', { r: 3, m: 4 }); box(160, 234, 3, 115, 7, 14, '#ffb52e', { r: 3, m: 4 }); box(53, 86, 1, 88, 106, 6, '#1b2348', { r: 7, b: 2 }); box(267, 73, 1, 88, 80, 6, '#1b2348', { r: 7, b: 2 }); } },
    skijump: { eye: [160, 90], D: 430, g: 260, ground: true, noLay: true, groupAir: true, look: 'snow', build() { for (const [x, a, b, z] of [[-160, 260, 260, -700], [120, 230, 200, -760], [380, 270, 290, -720], [620, 220, 210, -700]]) for (let i = 0; i < 8; i++) coinV(x, 300 - b * i / 8, z, a * (1 - i / 8.3), b / 7, i > 3 ? '#ffffff' : ['#7f9cc4', '#91acd0'][i % 2]); box(160, 320, -430, 3000, 80, 700, '#eaf3fb', { r: 0, m: 6 }); for (let i = 0; i < 16; i++) tree(-260 + i * 56, 282, -360 - (i * 37 % 90), 1.7, 'pine'); } },
    swimming: { eye: [160, 10], D: 430, g: 228, ground: true, deep: true, y0: 96, zmin: -700, look: { ...LOOK.sea, a: [.56, .62, .7] }, wide: 480, build() { const z0 = zOn(96), z1 = zOn(228); box(160, 262, (z0 + z1) / 2, 3600, 60, z1 - z0, '#25a6dc', { r: 0, b: 0, m: 2 }); box(160, 250, z1 + 60, 3600, 60, 120, '#eef3f8', { r: 0, b: 0, m: 6 }); box(160, 240, z0 - 30, 3600, 50, 60, '#eef3f8', { r: 0, b: 0, m: 6 }); crowd(-620, 940, 160, z0 - 90, 7, TEAM, 20, 20, 27, 2.3); } },
  });
  const statics = new Map();
  const lookOf = e => typeof e.look === 'string' ? LOOK[e.look] : e.look;
  function stage(name, col, as, draw) {  // 배경을 한 번만 만들어 두고 다시 씀
    const id = as || (name === 'plain' ? 'plain' + (col || '') : name), S = SCENE[name] || ENV.plain; if (E && used && E.id === id) return; flush(); E = { ...S, id, name: as || name }; cam = { x: S.eye[0], y: S.eye[1], D: S.D }; used = true; let s = statics.get(id);
    if (!s) { if (statics.size > 26) { const [k, v] = statics.entries().next().value; for (const q of KINDS) { gl.deleteBuffer(v.L[q].b); gl.deleteVertexArray(v.L.v[q]); } statics.delete(k); } s = { L: bundle(), top: null }; statics.set(id, s); const keep = L, t = top; L = s.L; top = new Float32Array(GW * GH); seeded(id.length * 31 + id.charCodeAt(id.length - 1)); if (S.build) S.build(); else { const k = col || [.1, .12, .2, 1]; box(160, 120, -52, 560, 420, 12, k, { r: 0, b: 0, m: as === 'galaxy' ? 3 : 7 }); if (draw) { const o = order; draw(); flush(); order = o; } else for (let i = 0; i < 70; i++) ballAt(seed() * 320, 20 + seed() * 220, -44, .5 + seed() * .8, '#dfe6ff', { m: 3 }); } s.top = top; s.L.up(); L = keep; top = t; }
    top.set(s.top); E.s = s; last = null;
  }

  /* ───── 화면에 내보내기 ───── */
  const mul4 = (a, b) => { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
  const shTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHN, SHN); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const shFB = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shFB); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shTex, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); const empty = gl.createVertexArray();
  Object.assign(U, { uSh: 0, uTex: 1, uHt: 2, uTx: 1 / SHN, uNq: [0, 1, 0] });
  const inst = (B, k, n) => { if (!B[k].n) return; gl.bindVertexArray(B.v[k]); if (k === 'quad') gl.drawArrays(gl.TRIANGLES, 0, B.quad.n); else gl.drawArraysInstanced(gl.TRIANGLES, 0, n, B[k].n); };
  const solids = (P, B) => { use(P); inst(B, 'hi', MESH[0].n); inst(B, 'lo', MESH[1].n); inst(B, 'rnd', MESH[2].n); };
  const norm = v => { const l = Math.hypot(...v); return v.map(a => a / l); }, linC = s => rgba(s).map(v => v * v * (v * .305 + .682) + v * .0125);
  const T = {
    ctx: c, canvas: cv, lost: false, coin: false, E: () => E,
    begin(t) { live.clear(); L = live; E = null; used = false; order = 0; overlay = []; later = []; alpha = 1; mat = [1, 0, 0, 1, 0, 0]; stackM = []; front = 0; pend = last = G0 = null; clock = t; top.fill(0); c.puff = false; },
    front(z, puff) { flush(); front = z; c.puff = !!puff; },
    craft() { stage('craft'); },
    end(out, K) {
      flush(); if (!E) stage('plain', [.1, .12, .2, 1]); const w = W * K, h = H * K; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const S = E, A = lookOf(S), B = S.s.L;
      const sway = calm || S.far ? 0 : Math.sin(clock * .55) * (S.ground ? 9 : 5), ex = cam.x - 160 + sway, ey = 120 - cam.y, D = cam.D, n = 20, f = S.far ? 4200 : 1600, l = (-160 - ex) * n / D, r = (160 - ex) * n / D, b = (-120 - ey) * n / D, t = (120 - ey) * n / D;
      const P = new Float32Array([2 * n / (r - l), 0, 0, 0, 0, 2 * n / (t - b), 0, 0, (r + l) / (r - l), (t + b) / (t - b), -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0]), V = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -ex, -ey, -D, 1]);
      const sun = norm(A.sun), R = S.wide || (S.ground ? 265 : 205), ctr = S.ground ? [0, 120 - (S.g || 200) + 50, S.wide ? -R * .55 : -60] : [0, 0, 0], X = norm([sun[2], 0, -sun[0]]), Y = [sun[1] * X[2] - sun[2] * X[1], sun[2] * X[0] - sun[0] * X[2], sun[0] * X[1] - sun[1] * X[0]], dt = (a, q) => a[0] * q[0] + a[1] * q[1] + a[2] * q[2], far2 = R * 4;
      const SV = new Float32Array([X[0], Y[0], sun[0], 0, X[1], Y[1], sun[1], 0, X[2], Y[2], sun[2], 0, -dt(X, ctr), -dt(Y, ctr), -dt(sun, ctr) - far2 / 2, 1]), SP = new Float32Array([1 / R, 0, 0, 0, 0, 1 / R, 0, 0, 0, 0, -2 / far2, 0, 0, 0, -1, 1]), sk = A.sky.map(linC);
      Object.assign(U, { uVP: mul4(P, V), uSVP: mul4(SP, SV), uEye: [ex, ey, D], uSun: sun, uSunC: A.c.map(v => v * .98), uSkyC: A.a, uGndC: A.b, uFogC: sk[3].slice(0, 3), uFog: S.ground ? (S.far ? .00012 : .00042) : 0, uTime: clock % 1000, uCol: A.sky.flatMap(q => rgba(q).slice(0, 3)), uHz: S.ground ? .62 : 1, uStar: A.star || 0, uSunK: A.moon ? .55 : A.low ? 1 : S.look === 'court' || S.look === 'room' || A.star ? 0 : .5, uSunP: A.low ? [.72, .5, .09] : A.moon ? [.8, .86, .055] : [.2, .97, .06] });
      const dim = on => { U.uDim = on && S.dim ? S.dim[3] : 0; U.uDimC = S.dim ? S.dim.slice(0, 3) : [0, 0, 0]; }; if (dirty) { gl.bindTexture(gl.TEXTURE_2D, atlas); gl.generateMipmap(gl.TEXTURE_2D); dirty = false; } live.up(); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, atlas); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, hts); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, shFB); gl.viewport(0, 0, SHN, SHN); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 4); solids(boxS, B); solids(boxS, live); use(sprS); inst(live, 'spr', grid.n); gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      dim(1); solids(boxP, B); dim(0); solids(boxP, live); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); use(sprP); inst(B, 'spr', grid.n); inst(live, 'spr', grid.n); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      if (S.ground) { gl.depthFunc(gl.LEQUAL); dim(1); use(skyP); dim(0); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS); }
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); use(quadP); inst(live, 'quad'); gl.depthMask(false); use(boxP); inst(B, 'glass', MESH[0].n); inst(live, 'glass', MESH[0].n); inst(B, 'gr', MESH[2].n); inst(live, 'gr', MESH[2].n); gl.depthMask(true); gl.disable(gl.BLEND);
      out.drawImage(cv, 0, 0, W, H); for (const g of overlay) g(out); const q = later; later = []; return q;
    },
    kit: { put, ballAt, egg, rod, box, quad4, coinV, tree, zOn: (...a) => zOn(...a), px: (...a) => px(...a), py: (...a) => py(...a), far, feet: y => feet(y), stage, head, SKIN }, count: () => KINDS.map(k => live[k].n).join('/'),
  };
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); T.lost = true; }); return T;
};
