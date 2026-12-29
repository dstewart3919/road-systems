// Pictures, light and shaders. Every surface in the scene shares one light model (LIGHT) and one set of uniforms (U).
import * as THREE from 'three';
import { LAYERS, L } from './layers.js';
import { N, CELL, HALF } from './land.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z), u = (v) => ({ value: v });
export const U = {
  tC: u(null), tN: u(null), tH: u(null), tK: u(null), tG: u(null), tS0: u(null), tS1: u(null), uM0: u(new THREE.Matrix4()), uM1: u(new THREE.Matrix4()), uSt: u(new THREE.Vector4(1 / 2048, .05, .3, 1)), tL: u(null),
  uSun: u(V3(.4, .7, .3)), uSunC: u(V3(3, 2.8, 2.5)), uSky: u(V3(.5, .65, .9)), uGnd: u(V3(.25, .22, .18)), uFog: u(V3(.7, .8, .9)), uZen: u(V3(.2, .4, .8)), uFogD: u(.0011), uNight: u(0), uTime: u(0), uWater: u(0), uExp: u(1), uWet: u(0), uEye: u(V3(0, 0, 0)), uFar: u(0), uHd: u([0, 1, 2].map(() => new THREE.Vector4())), uHv: u([0, 1, 2].map(() => new THREE.Vector3(1, 0, 0))),
};

/* ---------- raw textures: arrays and height data go straight to the graphics card ---------- */
export class Store {
  constructor(renderer) { this.r = renderer; this.gl = renderer.getContext(); }
  adopt(tex, handle) { const p = this.r.properties.get(tex); p.__webglTexture = handle; p.__webglInit = true; return tex; }
  array(size, n, srgb) {
    const g = this.gl, t = g.createTexture(), levels = Math.log2(size) + 1; g.bindTexture(g.TEXTURE_2D_ARRAY, t); g.texStorage3D(g.TEXTURE_2D_ARRAY, levels, srgb ? g.SRGB8_ALPHA8 : g.RGBA8, size, size, n); g.texParameteri(g.TEXTURE_2D_ARRAY, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D_ARRAY, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D_ARRAY, g.TEXTURE_WRAP_S, g.REPEAT); g.texParameteri(g.TEXTURE_2D_ARRAY, g.TEXTURE_WRAP_T, g.REPEAT);
    const e = g.getExtension('EXT_texture_filter_anisotropic'); if (e) g.texParameterf(g.TEXTURE_2D_ARRAY, e.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, g.getParameter(e.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); this.r.state.reset(); return { t, tex: this.adopt(new THREE.DataArrayTexture(null, size, size, n), t) };
  }
  put(a, layer, size, img) { const g = this.gl; g.bindTexture(g.TEXTURE_2D_ARRAY, a.t); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); g.texSubImage3D(g.TEXTURE_2D_ARRAY, 0, 0, 0, layer, size, size, 1, g.RGBA, g.UNSIGNED_BYTE, img); this.r.state.reset(); }
  mips(a) { const g = this.gl; g.bindTexture(g.TEXTURE_2D_ARRAY, a.t); g.generateMipmap(g.TEXTURE_2D_ARRAY); this.r.state.reset(); }
  grid(kind) { const g = this.gl, t = g.createTexture(), f = kind === 'float', q = f ? g.NEAREST : g.LINEAR; g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, f ? g.R32F : g.RGBA8, N, N); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, q); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, q); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); this.r.state.reset(); return { t, f, tex: this.adopt(new THREE.DataTexture(null, N, N), t) }; }
  fill(a, data, [i0, j0, i1, j1]) { const g = this.gl; g.bindTexture(g.TEXTURE_2D, a.t); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.pixelStorei(g.UNPACK_ROW_LENGTH, N); g.pixelStorei(g.UNPACK_SKIP_PIXELS, i0); g.pixelStorei(g.UNPACK_SKIP_ROWS, j0); g.texSubImage2D(g.TEXTURE_2D, 0, i0, j0, i1 - i0 + 1, j1 - j0 + 1, a.f ? g.RED : g.RGBA, a.f ? g.FLOAT : g.UNSIGNED_BYTE, data); g.pixelStorei(g.UNPACK_ROW_LENGTH, 0); g.pixelStorei(g.UNPACK_SKIP_PIXELS, 0); g.pixelStorei(g.UNPACK_SKIP_ROWS, 0); g.pixelStorei(g.UNPACK_ALIGNMENT, 4); this.r.state.reset(); }
}
export async function loadLayers(store, size, tick) {
  const C = store.array(size, LAYERS.length, true), M = store.array(size, LAYERS.length, false); let n = 0, cv = null; const total = LAYERS.length * 2, q = LAYERS.flatMap((l, i) => [[C, i, `tex/${l[0]}_c.webp`], [M, i, `tex/${l[0]}_n.webp`]]);
  const one = async () => { while (q.length) { const [a, i, url] = q.shift(); const im = new Image(); im.src = url; await im.decode().catch(() => new Promise((ok, no) => { if (im.complete && im.naturalWidth) ok(); else { im.onload = ok; im.onerror = () => no(new Error('Could not load ' + url)); } })); let src = im; if (im.naturalWidth !== size) { cv = document.createElement('canvas'); cv.width = cv.height = size; const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, size, size); src = cv; } store.put(a, i, size, src); tick(++n / total); } };
  await Promise.all(Array.from({ length: 6 }, one)); store.mips(C); store.mips(M); U.tC.value = C.tex; U.tN.value = M.tex;
}

/* ---------- shared GLSL ---------- */
const n1 = N.toFixed(1), cl = CELL.toFixed(4), hf = HALF.toFixed(3);
export const COMMON = `precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2D; precision highp sampler2DShadow;
uniform vec3 uSun,uSunC,uSky,uGnd,uFog,uZen,uEye; uniform float uFogD,uNight,uTime,uWater,uExp,uWet,uFar;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return vn(p)*.5+vn(p*2.03+7.1)*.3+vn(p*4.1+3.7)*.2;}
`;
export const HEIGHT = `uniform sampler2D tH; uniform sampler2D tK; uniform sampler2D tG;
float hAt(vec2 p){vec2 u=clamp((p+${hf})/${cl},0.,${(N - 1.001).toFixed(3)});ivec2 i=ivec2(u);vec2 f=u-vec2(i);float a=texelFetch(tH,i,0).r,b=texelFetch(tH,i+ivec2(1,0),0).r,c=texelFetch(tH,i+ivec2(0,1),0).r,d=texelFetch(tH,i+ivec2(1,1),0).r;return mix(mix(a,b,f.x),mix(c,d,f.x),f.y);}
vec2 gUV(vec2 p){return ((p+${hf})/${cl}+.5)/${n1};}
`;
export const LIGHT = `uniform sampler2DShadow tS0,tS1; uniform mat4 uM0,uM1; uniform vec4 uSt; uniform sampler2D tL; uniform vec4 uHd[3]; uniform vec3 uHv[3];
float sh1(sampler2DShadow t,vec4 c,float r){vec3 p=c.xyz/c.w;if(p.x<.01||p.y<.01||p.x>.99||p.y>.99||p.z>.999)return -1.;float s=0.;float a=h21(gl_FragCoord.xy)*6.283;vec2 d=vec2(cos(a),sin(a))*r,e=vec2(-d.y,d.x);s+=texture(t,vec3(p.xy+d*.9,p.z));s+=texture(t,vec3(p.xy-d*.9,p.z));s+=texture(t,vec3(p.xy+e*.45,p.z));s+=texture(t,vec3(p.xy-e*.45,p.z));return s*.25;}
float shadow(vec3 w,vec3 n){if(uSt.w<.5)return 1.;float s=sh1(tS0,uM0*vec4(w+n*uSt.y*1.6,1.),uSt.x*1.7);if(s<0.){s=sh1(tS1,uM1*vec4(w+n*uSt.z*1.4,1.),uSt.x*1.2);if(s<0.)s=1.;}return s;}
vec3 sky(vec3 d){float h=max(d.y,0.);vec3 c=mix(uFog,uZen,1.-exp(-h*3.4));float m=max(dot(d,uSun),0.);return c+uSunC*(.05*pow(m,8.)+.12*pow(m,64.));}
vec3 lit(vec3 alb,vec3 n,vec3 v,float ro,float me,float ao,vec3 w,float wrap){
  float nl=dot(n,uSun),s=nl>-.2?shadow(w,n):0.;float d=max((nl+wrap)/(1.+wrap),0.);vec3 hv=normalize(uSun+v);float nh=max(dot(n,hv),0.),nv=max(dot(n,v),.02),vh=max(dot(v,hv),0.);
  float a=ro*ro,a2=a*a+.0004,q=nh*nh*(a2-1.)+1.,D=a2/(3.1416*q*q),k=(ro+1.)*(ro+1.)*.125,G=.25/((max(nl,0.)*(1.-k)+k)*(nv*(1.-k)+k));vec3 f0=mix(vec3(.04),alb,me);vec3 F=f0+(1.-f0)*pow(1.-vh,5.);
  vec3 amb=mix(uGnd,uSky,n.y*.5+.5)*ao;vec3 dif=alb*(1.-me);vec3 c=dif*(uSunC*d*s*.318+amb);c+=uSunC*F*min(D*G,24.)*max(nl,0.)*s;
  vec3 r=reflect(-v,n);r.y=abs(r.y);float fr=pow(1.-nv,5.);vec3 E=mix(sky(r),mix(uGnd,uSky,.7),ro*ro);c+=E*(f0+(max(vec3(1.-ro),f0)-f0)*fr)*ao*(1.-ro*.75);
  if(uNight>.01){vec4 l=texture(tL,w.xz/${(HALF * 2).toFixed(2)}+.5);c+=alb*l.rgb*uNight*3.2*(.4+.6*max(n.y,0.));for(int i=0;i<3;i++){if(uHd[i].w<.5)break;vec3 q=w-uHd[i].xyz;float l2=length(q);q/=max(l2,.1);c+=alb*vec3(1.,.9,.7)*uNight*6.*smoothstep(.80,.995,dot(q,uHv[i]))*smoothstep(75.,4.,l2)*(.35+.65*max(dot(n,-q),0.));}}
  return c;}
vec3 haze(vec3 c,vec3 w){vec3 d=w-uEye;float l=length(d);d/=max(l,.001);float hh=max(0.,(uEye.y+w.y)*.5);float f=1.-exp(-l*uFogD*exp(-hh*.004));f=max(f,smoothstep(900.,2500.,l));float m=max(dot(d,uSun),0.);vec3 fc=mix(uFog,uZen,clamp(d.y*1.1,0.,.5))+uSunC*.06*pow(m,6.);return mix(c,fc,clamp(f,0.,1.));}
vec4 show(vec3 c,float a){c*=uExp;c=max(mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.16),0.);c=max(c,0.);c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));c+=(h21(gl_FragCoord.xy+.7)-.5)/255.;return vec4(c,a);}
`;
const TEX = `uniform sampler2DArray tC,tN;
struct Lay{vec3 c;vec2 n;float h;};
Lay lay(float i,vec2 uv,vec2 dx,vec2 dy){Lay o;o.c=textureGrad(tC,vec3(uv,i),dx,dy).rgb;vec3 q=textureGrad(tN,vec3(uv,i),dx,dy).rgb;o.n=vec2(q.x,1.-q.y)*2.-1.;o.h=q.z;return o;}
`;
const pick = (...k) => Object.fromEntries(k.map((x) => [x, U[x]])), ALL = ['uSun', 'uSunC', 'uSky', 'uGnd', 'uFog', 'uZen', 'uEye', 'uFogD', 'uNight', 'uTime', 'uWater', 'uExp', 'uWet', 'uFar', 'tS0', 'tS1', 'uM0', 'uM1', 'uSt', 'tL', 'uHd', 'uHv'];
const mk = (o) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, ...o });

/* ---------- ground ---------- */
const TV = `${COMMON}${HEIGHT} in vec3 aO; out vec3 vW; void main(){vec2 p=aO.xy+position.xz*aO.z;ivec2 i=clamp(ivec2(floor((p+${hf})/${cl}+.5)),ivec2(0),ivec2(${N - 1}));float h=texelFetch(tH,i,0).r-position.y*aO.z*.9;vec4 w=vec4(p.x,h,p.y,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`;
export function groundMat() {
  return mk({ uniforms: { ...pick(...ALL, 'tC', 'tN', 'tH', 'tK', 'tG'), uA: u(new Float32Array(6)), uT: u(new Float32Array(6)), uTint: u(V3(1, 1, 1)), uBio: u(new THREE.Vector4(0, 999, 0, 0)), uCur: u(new THREE.Vector4(0, 0, 0, 0)), uRk: u(V3(1, 1, 1)) }, vertexShader: TV,
    fragmentShader: `${COMMON}${HEIGHT}${TEX}${LIGHT} in vec3 vW; out vec4 o; uniform float uA[6],uT[6]; uniform vec3 uTint,uRk; uniform vec4 uBio,uCur;
vec3 un(vec2 n){return vec3(n.x,sqrt(max(0.,1.-dot(n,n))),n.y);}
void main(){vec2 p=vW.xz;vec4 k=texture(tK,gUV(p));if(k.r>.5)discard;vec4 g=texture(tG,gUV(p));vec2 g2=g.xy*2.-1.;vec3 N0=normalize(vec3(g2.x,sqrt(max(.02,1.-dot(g2,g2))),g2.y));
float dist=distance(vW,uEye),y=vW.y,n1=fb(p*.021),n2=fb(p*.12+9.),n3=vn(p*.9),st=1.-N0.y;vec2 dx=dFdx(p),dy=dFdy(p);
float far=smoothstep(35.,190.,dist);
#define SM(i) lay(uA[i],p/uT[i],dx/uT[i],dy/uT[i])
Lay a=SM(1),b=SM(2);float mb=smoothstep(.42,.6,n1+.14*(n2-.5)+.1*(b.h-a.h));vec3 c=mix(a.c,b.c,mb);vec2 n=mix(a.n,b.n,mb);float h=mix(a.h,b.h,mb);
if(far>0.){vec2 q=p*.19+n2*.6;Lay f=lay(uA[1],q/uT[1],dx*.19/uT[1],dy*.19/uT[1]);c=mix(c,f.c*(.75+.5*n2),far*.7);n*=1.-far*.6;}
c*=uTint*(.74+.52*n1)*(.86+.28*n2);
float ro=.92,cut=k.g,fil=k.b;
{float e=max(cut,fil*.8)*smoothstep(.02,.35,max(cut,fil*.8)+(n2-.5)*.5+(n3-.5)*.3);if(e>.01){Lay s=lay(uA[5],p/uT[5],dx/uT[5],dy/uT[5]);float m=smoothstep(.25,.75,e*(1.15-.55*step(st,.12))+(s.h-h)*.35+(n2-.6)*.9);c=mix(c,s.c*(.8+.4*n2),m);n=mix(n,s.n,m);h=mix(h,s.h,m);}}
{float r=smoothstep(.20,.36,st+(n2-.5)*.14+(h-.5)*.08+cut*.06);if(uBio.z>.5)r=max(r,smoothstep(.12,.24,st+(n2-.5)*.1));if(r>.01){vec3 w3=pow(abs(N0),vec3(6.));w3/=w3.x+w3.y+w3.z;vec2 ux=vec2(vW.z,vW.y),uz=vec2(vW.x,vW.y);float t=uT[3];Lay rx=lay(uA[3],ux/t,dFdx(ux)/t,dFdy(ux)/t),rz=lay(uA[3],uz/t,dFdx(uz)/t,dFdy(uz)/t);vec3 rc=(rx.c*w3.x+rz.c*w3.z)/max(w3.x+w3.z,.001);vec2 rn=vec2(rz.n.x*w3.z,rx.n.x*w3.x)*1.2;float rh=mix(rx.h,rz.h,w3.z/max(w3.x+w3.z,.001));float m=smoothstep(.35,.65,r+(rh-h)*.25);c=mix(c,rc*uRk*(.7+.6*n2)*mix(vec3(1.),vec3(.86,.92,.78),smoothstep(.5,.7,n1)*.6),m);n=mix(n,rn,m);ro=mix(ro,.86,m);}}
{float s=smoothstep(uBio.x+.9,uBio.x-.5,y+(n2-.5)*1.6)*step(-90.,uWater);if(s>.01){Lay d=SM(0);float m=smoothstep(.3,.7,s+(d.h-h)*.3);c=mix(c,d.c,m);n=mix(n,d.n,m);}float w=smoothstep(uWater+.45,uWater-.05,y)*step(-90.,uWater);c*=1.-.45*w;ro=mix(ro,.35,w*step(uWater-.02,y));}
{float s=smoothstep(uBio.y-5.,uBio.y+6.,y+(n1-.5)*22.+(n2-.5)*8.)*smoothstep(.42,.26,st+(n2-.5)*.1);if(s>.01){vec2 q=p/2.2;Lay d=lay(${L.snow}.,q,dx/2.2,dy/2.2);c=mix(c,d.c,s);n=mix(n,d.n*.6,s);ro=mix(ro,.7,s);}}
c*=1.-.22*k.a*(1.-cut);
vec3 T=normalize(vec3(N0.y,-N0.x,0.)),B=cross(N0,T);vec3 nn=normalize(N0+(T*n.x-B*n.y)*.85*(1.-far*.5));
vec3 v=normalize(uEye-vW);if(uWet>0.){c*=1.-.35*uWet;ro=mix(ro,.45,uWet*.7);}
vec3 r=lit(c,nn,v,ro,0.,g.z*(.72+.28*h),vW,.12);
if(uCur.w>0.){float d=distance(p,uCur.xy),w=max(fwidth(d),.02);float ring=smoothstep(w*2.2,w*.8,abs(d-uCur.z));r=mix(r,vec3(1.3),ring*.85*uCur.w);}
o=show(haze(r,vW),1.);}` });
}
export const groundDepth = () => mk({ uniforms: pick('tH', 'tK', 'tG', ...ALL.slice(0, 14)), vertexShader: TV, fragmentShader: `precision highp float; precision highp sampler2D; uniform sampler2D tK; in vec3 vW; out vec4 o; void main(){if(texture(tK,((vW.xz+${hf})/${cl}+.5)/${n1}).r>.5)discard;o=vec4(1.);}`, side: THREE.DoubleSide });

/* ---------- land beyond the map ---------- */
export const farMat = () => mk({ uniforms: { ...pick(...ALL), uC1: u(V3(.1, .12, .04)), uC2: u(V3(.05, .08, .02)), uC3: u(V3(.25, .23, .2)), uSnowY: u(999) }, vertexShader: `${COMMON} out vec3 vW,vN; void main(){vW=position;vN=normal;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragmentShader: `${COMMON}${LIGHT} in vec3 vW,vN; out vec4 o; uniform vec3 uC1,uC2,uC3; uniform float uSnowY; void main(){if(max(abs(vW.x),abs(vW.z))<${(HALF - 1.5).toFixed(1)})discard;vec3 n=normalize(vN);float a=fb(vW.xz*.021),b=fb(vW.xz*.09);vec3 c=mix(uC1,uC2,smoothstep(.36,.66,a+.25*(b-.5))*.75)*(.8+.4*b);c=mix(c,uC3,smoothstep(.2,.36,1.-n.y+(b-.5)*.14));c=mix(c,vec3(.6,.66,.72),smoothstep(uSnowY-5.,uSnowY+6.,vW.y+(a-.5)*22.));o=show(haze(lit(c,n,normalize(uEye-vW),.95,0.,.9,vW,.1),vW),1.);}` });

/* ---------- road surfaces ---------- */
export const RV = `${COMMON} in vec2 aST; in vec2 aD; in vec4 aE; in vec4 aA; in vec4 aB; in vec3 aTA; in vec3 aTB; in vec4 aJ;
out vec3 vW,vN; out vec2 vST; out vec2 vD; out vec4 vE; flat out vec4 vA,vB; flat out vec3 vTA,vTB; out vec4 vJ; uniform float uLift;
void main(){vW=position;vN=normal;vST=aST;vD=aD;vE=aE;vA=aA;vB=aB;vTA=aTA;vTB=aTB;vJ=aJ;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);gl_Position.z-=uLift*gl_Position.w*.0000012;}`;
/* aE  distance past the seam between A and B, softness, raggedness, height below the nominal surface (for puddles)
   aA  layer, tile (negative: world space), kind, quarter turn     aB the same for the neighbour; layer -1: fades to the ground
   aJ  distance outside a joined road, +1 or -1 which side of it, flags, corner reach */
export function roadMat() {
  return mk({ uniforms: { ...pick(...ALL, 'tC', 'tN'), uLn: u(Array.from({ length: 10 }, () => new THREE.Vector4(99, 0, 0, 1))), uP: u(new THREE.Vector4(3, 0, .4, 0)), uQ: u(new THREE.Vector4(0, 0, 1e6, 0)), uR: u(new THREE.Vector4(0, 0, 0, 0)), uLift: u(1), uHi: u(0), uPom: u(1) }, transparent: true, depthWrite: true, vertexShader: RV,
    // uP: half width, soft edges at joins, wear, wetness of ruts   uQ: length, zebra, reveal, runway   uR: broken, lane count, packed layer, packed amount
    fragmentShader: `${COMMON}${TEX}${LIGHT} in vec3 vW,vN; in vec2 vST; in vec2 vD; in vec4 vE; flat in vec4 vA,vB; flat in vec3 vTA,vTB; in vec4 vJ; out vec4 o; uniform vec4 uLn[10],uP,uQ,uR; uniform float uHi,uPom;
vec2 coord(vec4 a){vec2 q=a.y<0.?vW.xz:vST;q/=abs(a.y);return a.w>.5?q.yx:q;}
float ln(float d,float w){float f=fwidth(d);return smoothstep(w+f,w-f,abs(d));}
void main(){if(vST.x>uQ.z)discard;float t=vST.y,s=vST.x,h=uP.x,at=abs(t),X=vJ.x;float kA=vA.z,kB=vB.z;
float n2=fb(vW.xz*.55),n3=vn(vW.xz*3.1),nf=vn(vW.xz*9.),wear=uP.z;
bool lead=vJ.z>.5;float al=1.;
// meeting another road: hard ones are cut at its edge, loose ones spill onto it
if(X<8.){if(uP.y>.5&&!lead){al*=max(smoothstep(-1.6,-.2,X+(n2-.5)*1.3+(nf-.5)*.4),smoothstep(-.25,0.,X));}else if(!lead&&X<0.)discard;}
vec3 N0=normalize(vN);vec3 S=normalize(vec3(vD.x,0.,vD.y)-N0*dot(N0,vec3(vD.x,0.,vD.y))),T=cross(S,N0);vec3 v=normalize(uEye-vW);float dist=distance(vW,uEye);
vec2 uA_=coord(vA),dax=dFdx(uA_),day=dFdy(uA_);vec2 uB_=coord(vB),dbx=dFdx(uB_),dby=dFdy(uB_);
if(uPom>.5&&dist<26.){float dep=(kA>7.5?.030:kA>3.5&&kA<4.5?.022:.007)*smoothstep(26.,12.,dist);vec2 vt=vec2(dot(v,S),dot(v,T));vec2 q=vA.y<0.?v.xz:vt;q=-(q/max(dot(v,N0),.28))*dep/abs(vA.y);if(vA.w>.5)q=q.yx;float H=1.,ph=1.,pr=0.;vec2 uv=uA_;const int M=9;float st=1./float(M);for(int i=0;i<M;i++){float hh=textureGrad(tN,vec3(uv,vA.x),dax,day).z;if(hh>=H)break;pr=hh;ph=H;H-=st;uv+=q*st;}uA_=mix(uv,uv-q*st,.35);}
Lay a=lay(vA.x,uA_,dax,day);vec3 c=a.c*vTA;vec2 n=a.n;float ht=a.h,ro=kA<1.5?.86:kA<2.5?.88:.95,ra=1.;
if(uR.z>-.5&&kA>3.5&&kA<4.5){vec2 q=vW.xz/2.2;Lay p=lay(uR.z,q,dFdx(q),dFdy(q));float g=min(.85,h*.45),d=min(abs(at-g),h>2.8?abs(at-g-1.6):9.);float m=smoothstep(.75,.15,d+(n2-.5)*.45)*uR.w;m=smoothstep(.25,.75,m+(p.h-ht)*.3);c=mix(c,p.c,m);n=mix(n,p.n*.6,m);ht=mix(ht,p.h,m);}
// seam to the next band
float e=vE.x+(n2-.5)*vE.z*1.3+(nf-.5)*vE.z*.5;float mB=vE.y>0.?smoothstep(-vE.y,vE.y,e):step(0.,e);
if(vB.x>-.5){if(mB>0.){Lay b=lay(vB.x,uB_,dbx,dby);if(vE.y>0.)mB=smoothstep(.3,.7,mB+(b.h-ht)*.35);c=mix(c,b.c*vTB,mB);n=mix(n,b.n,mB);ht=mix(ht,b.h,mB);if(mB>.5){kA=kB;ro=kB<2.5?.88:.95;}}}
else al*=1.-(vE.y>0.?smoothstep(.25,.75,mB+(.5-ht)*.3*step(.01,mB)):mB);
if(al<.02)discard;
c*=.84+.32*fb(vW.xz*.13);
float wetH=0.;
if(kA<1.5){// paved: polished wheel tracks, oil, sealed cracks, patches
  float lw=uR.y>0.?h/uR.y:h;float u=fract(at/lw)*lw,wt=min(abs(u-lw*.27),abs(u-lw*.77));float tr=smoothstep(.55,.1,wt);c*=1.+.16*tr*wear;ro-=.10*tr*wear;float oil=smoothstep(.5,.05,abs(u-lw*.52))*smoothstep(.35,.8,vn(vec2(s*.21,t*.7)));c*=1.-.30*oil*wear;
  float ck=abs(vn(vec2(s*.33,t*.55)+n2*.7)-.5);float cr=smoothstep(.016,.004,ck)*smoothstep(.45,.62,fb(vec2(s,t)*.045+3.))*(wear*1.1+uR.x);c*=1.-.65*clamp(cr,0.,1.);
  float px=step(.86-.12*wear-.1*uR.x,h21(floor(vec2(s/6.3,t/lw+50.))));vec2 pf=fract(vec2(s/6.3,t/lw+50.));float pi=px*step(.12,pf.x)*step(pf.x,.66)*step(.1,pf.y)*step(pf.y,.9);c*=1.-.28*pi*step(.2,wear+uR.x);
  if(uR.x>.5){float cc=abs(vn(vW.xz*1.1+n2)-.5);float g=smoothstep(.05,.0,cc)*smoothstep(.4,.6,n2+.1);Lay m=lay(${L.meadow}.,vW.xz/1.2,dFdx(vW.xz)/1.2,dFdy(vW.xz)/1.2);c=mix(c,vec3(.02),smoothstep(.09,.02,cc)*.7);c=mix(c,m.c*1.7,g*.9);float ho=smoothstep(.62,.68,vn(vW.xz*.33+4.));Lay q=lay(${L.dirt}.,vW.xz/2.,dFdx(vW.xz)/2.,dFdy(vW.xz)/2.);c=mix(c,q.c*.7,ho);}
  // paint
  float P=0.;vec3 pc=vec3(.80,.80,.76);float inJ=lead?smoothstep(.1,-.2,X):0.;
  for(int i=0;i<10;i++){vec4 l=uLn[i];if(l.x>90.)break;float w=abs(l.y);float m=ln(t-l.x,w);if(l.z>0.){float f=mod(s,l.w);m*=smoothstep(0.,.06,f)*smoothstep(l.z+.06,l.z,f);}if(abs(l.x)>h-1.6&&lead)m*=1.-inJ;if(!lead&&X<14.){float e3=uQ.y>.5?uQ.y+5.8:2.2;m*=smoothstep(e3,e3+.1,X);}if(m>P){P=m;pc=l.y<0.?vec3(.80,.50,.05):vec3(.80,.80,.76);}}
  if(!lead&&X<16.&&uQ.w<.5&&uP.y<.5&&uLn[0].x<90.){float so=uQ.y;float side=t*vJ.y;float m=ln(X-(so>.5?so+5.4:1.7),.22)*step(.12,side)*step(at,h-.35);P=max(P,m);if(m>.5)pc=vec3(.8,.8,.76);if(so>.5){float z=ln(X-so-2.9,1.45)*step(at,h-.25)*step(.5,fract(t/1.15+.25));if(z>P){P=z;pc=vec3(.82,.82,.78);}}}
  if(uQ.w>.5){float e2=min(s,uQ.x-s);float z=step(8.,e2)*step(e2,34.)*step(.5,fract(at/3.4+.25))*step(at,h-2.)*step(1.2,at);P=max(P,z);float z2=step(70.,e2)*step(e2,92.)*step(4.,at)*step(at,7.);P=max(P,z2);if(e2<38.)P*=step(8.,e2)*step(1.2,at);float rb=smoothstep(130.,60.,e2)*smoothstep(8.,2.,at);c*=1.-.45*rb*(.5+n2);pc=vec3(.8);}
  P*=smoothstep(.1,.45,1.-wear*.9+(ht-.5)*.5+(n2-.5)*.9*wear+.12)*(1.-.4*wear*nf)*(1.-uR.x*.55);c=mix(c,pc,P*.92);ro=mix(ro,.62,P);n*=1.-.5*P;}
else if(kA>4.5&&kA<5.5){float z=step(.5,fract(s/3.));c=mix(vec3(.55,.03,.025),vec3(.74),z)*(.8+.3*n2);ro=.6;n*=.4;}
else if(kA>3.5&&kA<4.5){wetH=uP.w;}
if(kA<4.5&&kA>3.5&&wetH+uWet>0.){float lv=vE.w-.055*max(wetH,uWet*.7)+(ht-.5)*.03+(n2-.5)*.05;float wt=smoothstep(.05,-.02,lv)*step(.01,wetH+uWet);c*=1.-.45*wt;ro=mix(ro,.55,wt);float pu=smoothstep(.0,-.02,lv+.045);ro=mix(ro,.045,pu);n*=1.-pu*.97;c=mix(c,c*.55,pu);ra=1.+pu;}
if(uWet>0.){float pu=smoothstep(.55,.72,fb(vW.xz*.31+4.)+uWet*.28+(1.-ht)*.1)*uWet*step(kA,3.4);c*=1.-.42*uWet;ro=mix(mix(ro,.32,uWet*.8),.05,pu);n*=1.-.9*pu;}
vec3 nn=normalize(N0+(vA.y<0.?vec3(n.x,0.,n.y):vA.w>.5?T*n.x+S*n.y:S*n.x+T*n.y)*.8);
vec3 r=lit(c,nn,v,ro,0.,.62+.38*ht,vW,.05);
if(uHi>0.)r=mix(r,r*1.25+vec3(.10,.16,.20),uHi*(.5+.2*sin(uTime*4.-s*.3)));
o=show(haze(r,vW),al);}` });
}

/* ---------- everything solid: kerbs, bridges, rails, posts, vehicles ----------
   aM: layer, roughness, metal, glow   aC: tint */
const SV = (inst) => `${COMMON} in vec4 aM; in vec3 aC; in float aX; ${inst ? 'in mat4 iM; in vec4 iC;' : ''} out vec3 vW,vN,vC; out vec2 vU; flat out vec4 vM; out float vX; uniform float uLift; uniform float uBorn;
void main(){vM=aM;vU=uv;vC=aC;vX=aX;vec4 w=vec4(position,1.);vec3 n=normal;${inst ? 'float g=clamp((uTime-iC.w)*3.,0.,1.);g=g*(2.-g);w.xyz*=mix(.001,1.,g);w=iM*w;n=mat3(iM)*n;vC*=iC.rgb;' : ''}vW=w.xyz;vN=n;gl_Position=projectionMatrix*viewMatrix*w;}`;
export function solidMat(inst, o = {}) {
  return mk({ uniforms: { ...pick(...ALL, 'tC', 'tN'), uLift: u(0), uBorn: u(-9), uReveal: u(1e6), uHi: u(0) }, side: THREE.DoubleSide, vertexShader: SV(inst), ...o,
    fragmentShader: `${COMMON}${TEX}${LIGHT} in vec3 vW,vN,vC; in vec2 vU; flat in vec4 vM; in float vX; out vec4 o; uniform float uReveal,uHi;
void main(){if(vX>uReveal||vX<-.5)discard;vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;vec3 v=normalize(uEye-vW);vec2 dx=dFdx(vU),dy=dFdy(vU);vec3 c=vC;float ht=.6;
if(vM.x>-.5){Lay a=lay(vM.x,vU,dx,dy);c*=a.c;ht=a.h;vec3 px=dFdx(vW),py=dFdy(vW);vec3 T=normalize(px*dy.y-py*dx.y+1e-7),B=normalize(py*dx.x-px*dy.x+1e-7);n=normalize(n+(T*a.n.x+B*a.n.y)*.7);}
float ro=vM.y;if(uWet>0.){c*=1.-.25*uWet;ro=mix(ro,.3,uWet*.6);}
float gd=vW.y;vec3 r=lit(c,n,v,ro,vM.z,.6+.4*ht,vW,.05);r+=vC*max(0.,vM.w)*(.35+uNight*5.);if(uHi>0.)r=mix(r,r*1.25+vec3(.10,.16,.20),uHi*.6);o=show(haze(r,vW),1.);}` });
}
export const solidDepth = (inst) => mk({ uniforms: { uTime: U.uTime, uLift: u(0), uBorn: u(-9), uReveal: u(1e6) }, side: THREE.DoubleSide, vertexShader: SV(inst), fragmentShader: `precision highp float; in float vX; uniform float uReveal; out vec4 o; void main(){if(vX>uReveal||vX<-.5)discard;o=vec4(1.);}` });

/* ---------- leaves: alpha-tested cards that bend in the wind ---------- */
const FV = `${COMMON} in vec4 aM; in vec3 aC; in mat4 iM; in vec4 iC; out vec3 vW,vN,vC; out vec2 vU; flat out float vK; void main(){vU=uv;vK=aM.x;vec4 w=vec4(position,1.);vec3 n=normal;vC=aC*iC.rgb;w=iM*w;n=normalize(mat3(iM)*n);float b=aM.y;w.x+=sin(uTime*1.3+w.x*.21+w.z*.17)*b*.10+sin(uTime*3.7+w.x*1.3)*b*.03;w.z+=cos(uTime*1.1+w.x*.19)*b*.08;vW=w.xyz;vN=n;gl_Position=projectionMatrix*viewMatrix*w;}`;
export const leafMat = (tex) => mk({ uniforms: { ...pick(...ALL), tF: u(tex) }, side: THREE.DoubleSide, vertexShader: FV, fragmentShader: `${COMMON}${LIGHT} uniform sampler2D tF; in vec3 vW,vN,vC; in vec2 vU; flat in float vK; out vec4 o; void main(){vec4 t=texture(tF,vU);float a=t.a;if(a<.42)discard;vec3 n=normalize(vN),v=normalize(uEye-vW);vec3 c=t.rgb*vC;float back=max(0.,dot(-v,uSun));vec3 r=lit(c,n,v,.8,0.,.55+.45*clamp(n.y*.5+.5,0.,1.),vW,.45);r+=c*uSunC*pow(back,4.)*.16;o=show(haze(r,vW),1.);}` });
export const leafDepth = (tex) => mk({ uniforms: { uTime: U.uTime, tF: u(tex) }, side: THREE.DoubleSide, vertexShader: FV, fragmentShader: `precision highp float; uniform sampler2D tF; in vec2 vU; out vec4 o; void main(){if(texture(tF,vU).a<.42)discard;o=vec4(1.);}` });

/* ---------- grass blades around the camera, placed by the vertex shader ---------- */
export const grassMat = () => mk({ uniforms: { ...pick(...ALL, 'tH', 'tK', 'tG'), uC: u(new THREE.Vector4(0, 0, 60, .9)), uG1: u(V3(.09, .13, .03)), uG2: u(V3(.2, .2, .06)), uAmt: u(1) }, side: THREE.DoubleSide,
  vertexShader: `${COMMON}${HEIGHT} in vec3 aG; out vec3 vW,vN,vC; uniform vec4 uC; uniform vec3 uG1,uG2; uniform float uAmt;
void main(){float gs=uC.w;vec2 cell=aG.xy+floor(uC.xy/gs);vec2 j=vec2(h21(cell),h21(cell+17.3));vec2 p=(cell+j)*gs;float d=distance(p,uC.xy)/uC.z;vec4 k=texture(tK,gUV(p));vec4 g=texture(tG,gUV(p));vec2 g2=g.xy*2.-1.;float ny=sqrt(max(0.,1.-dot(g2,g2)));float h=hAt(p);
float keep=step(k.r,.3)*step(abs(p.x),${(HALF - 2).toFixed(1)})*step(abs(p.y),${(HALF - 2).toFixed(1)})*smoothstep(.78,.86,ny)*step(uWater+.7,h)*(1.-smoothstep(.72,1.,d));float n=fb(p*.12+9.),r=h21(cell+3.1);keep*=step(r,uAmt*(.35+.9*n)*(1.-.75*k.g)*(1.-.35*k.a));
float sz=(.55+.8*h21(cell+9.7))*(.7+.7*n)*keep*(1.-.55*k.a);float a=aG.z*6.283+r*6.283;vec2 q=vec2(cos(a),sin(a));vec3 lp=position*vec3(1.,1.,1.)*sz;vec2 xz=vec2(lp.x*q.x-lp.z*q.y,lp.x*q.y+lp.z*q.x);float w=(sin(uTime*1.7+p.x*.35+p.y*.22)+.5*sin(uTime*3.9+p.x*1.1))*.10*position.y*position.y*3.;vec3 W=vec3(p.x+xz.x+w*sz,h+lp.y-.02,p.y+xz.y+w*.6*sz);vW=W;vN=normalize(vec3(g2.x*.8,1.,g2.y*.8));vC=mix(uG1,uG2,clamp(n*1.3-.35+position.y*.7+.3*(r-.5),0.,1.))*(.45+position.y*1.7);if(keep<.01)W=vec3(0.,-999.,0.);gl_Position=projectionMatrix*viewMatrix*vec4(W,1.);}`,
  fragmentShader: `${COMMON}${LIGHT} in vec3 vW,vN,vC; out vec4 o; void main(){vec3 n=normalize(vN),v=normalize(uEye-vW);vec3 r=lit(vC,n,v,.85,0.,1.,vW,.35);o=show(haze(r,vW),1.);}` });

/* ---------- water and sky ---------- */
export const waterMat = () => mk({ uniforms: { ...pick(...ALL, 'tH', 'tK', 'tG'), uIce: u(0), uSea: u(0) }, transparent: true, vertexShader: `${COMMON} out vec3 vW; void main(){vW=vec3(position.x,uWater,position.z);gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.);}`,
  fragmentShader: `${COMMON}${HEIGHT}${LIGHT} in vec3 vW; out vec4 o; uniform float uIce,uSea;
vec2 wv(vec2 p,float t){float e=.12;float a=fb(p+vec2(t*.35,t*.2))+.6*fb(p*2.3-vec2(t*.3,-t*.41));float b=fb(p+vec2(e,0.)+vec2(t*.35,t*.2))+.6*fb((p+vec2(e,0.))*2.3-vec2(t*.3,-t*.41));float c=fb(p+vec2(0.,e)+vec2(t*.35,t*.2))+.6*fb((p+vec2(0.,e))*2.3-vec2(t*.3,-t*.41));return vec2(b-a,c-a)/e;}
void main(){vec2 p=vW.xz;bool inn=max(abs(p.x),abs(p.y))<${(HALF - .5).toFixed(1)};float dep=inn?uWater-hAt(p):8.;if(dep<-.02)discard;float dist=distance(vW,uEye);vec2 g=wv(p*.42,uTime*.8)*(.085/(1.+dist*.018))*(1.-uIce);vec3 n=normalize(vec3(-g.x,1.,-g.y));vec3 v=normalize(uEye-vW);float nv=max(dot(n,v),0.);float F=.02+.98*pow(1.-nv,5.);vec3 r=reflect(-v,n);r.y=abs(r.y)+.02;vec3 R=sky(normalize(r));float s=shadow(vW,vec3(0.,1.,0.));vec3 hv=normalize(uSun+v);float sp=pow(max(dot(n,hv),0.),420.)*7.;
vec3 deep=mix(vec3(.018,.042,.036),vec3(.010,.045,.070),uSea),sha=mix(vec3(.11,.12,.07),vec3(.07,.22,.20),uSea);float dd=exp(-max(dep,0.)*.75);vec3 body=mix(deep,sha,dd)*(uSunC*.318*(.4+.6*s)+uSky);float al=1.-exp(-max(dep,0.)*2.1);al=max(al,F);
float fo=smoothstep(.30,.0,dep+(fb(p*1.4+uTime*.3)-.5)*.28)*.55;vec3 c=mix(body,R,F)+uSunC*sp*s*(1.-uIce);if(uIce>.5){float k=fb(p*.3),cr=smoothstep(.02,.004,abs(vn(p*.17+k)-.5));vec3 i=mix(vec3(.42,.56,.62),vec3(.72,.80,.86),smoothstep(.35,.65,k));i=mix(i,vec3(.85,.9,.94),cr*.7+smoothstep(.55,.7,fb(p*.09))*.8);c=lit(i,n,v,.25,0.,1.,vW,.2);al=1.;fo=0.;}
c=mix(c,vec3(.75)*(uSunC*.3*s+uSky),fo);al=max(al,fo);o=show(haze(c,vW),clamp(al*smoothstep(-.02,.05,dep),0.,1.));}` });
export const skyMat = () => mk({ uniforms: pick(...ALL), side: THREE.BackSide, depthWrite: false, depthTest: false, vertexShader: `out vec3 vD; void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}`,
  fragmentShader: `${COMMON}${LIGHT} in vec3 vD; out vec4 o; void main(){vec3 d=normalize(vD);vec3 c=sky(d);float m=dot(d,uSun);c+=uSunC*14.*smoothstep(.99985,.99995,m);if(d.y>.02){vec2 p=d.xz/(d.y+.12)*1.15+uTime*.004;float a=fb(p*1.1)+.35*fb(p*3.7+2.);float k=smoothstep(.70,1.02,a)*smoothstep(.02,.2,d.y);float l=smoothstep(.70,1.02,fb(p*1.1+uSun.xz*.09)+.35*fb(p*3.7+2.));vec3 cc=uSky*1.25+uSunC*(.27*(1.-.6*l)+.25*pow(max(m,0.),10.));c=mix(c,cc,k*.82);}if(uNight>.3&&d.y>0.){vec2 q=floor(d.xz/(d.y+.4)*150.);float s=step(.9972,h21(q));c+=s*uNight*.7*h21(q+4.);}o=show(c,1.);}` });
/* steam and exhaust: soft round puffs that always face the eye */
export const smokeMat = () => mk({ uniforms: pick(...ALL), transparent: true, depthWrite: false, vertexShader: `${COMMON} in vec4 aP; in vec2 aQ; out vec2 v; out vec3 vW; flat out vec2 q; void main(){v=position.xy;q=aQ;vec4 p=viewMatrix*vec4(aP.xyz,1.);p.xy+=position.xy*aP.w;vW=aP.xyz;gl_Position=projectionMatrix*p;}`, fragmentShader: `${COMMON}${LIGHT} in vec2 v; in vec3 vW; flat in vec2 q; out vec4 o; void main(){float d=length(v);if(d>1.)discard;float n=fb(v*1.7+vW.xz*.3+q.x*2.);float a=smoothstep(1.,.15,d+(n-.5)*.7)*(1.-q.x)*smoothstep(0.,.06,q.x)*mix(.62,.3,q.y);vec3 c=mix(vec3(.86),vec3(.07),q.y)*(uSky*1.1+uSunC*.22*(.75+.35*v.y));o=show(haze(c,vW),a);}` });
/* the line being drawn */
export const penMat = () => mk({ uniforms: { uCol: u(new THREE.Vector4(1, 1, 1, .9)), uTime: U.uTime }, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, vertexShader: `in vec2 aST; out vec2 v; void main(){v=aST;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`, fragmentShader: `precision highp float; in vec2 v; out vec4 o; uniform vec4 uCol; uniform float uTime; void main(){float a=abs(v.y),e=smoothstep(1.,.86,a),b=smoothstep(.80,.9,a);float d=step(.5,fract((v.x-uTime*6.)/5.));o=vec4(uCol.rgb,uCol.a*e*(.22+.78*b+.22*d*(1.-b)));}` });
