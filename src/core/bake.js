import * as THREE from 'three';
import { Pass, rt } from './pass.js';
import { common } from '../glsl/common.js';

export const WORLD = 1600;      // surface domain width, 1 unit = 10 m
export const heightGLSL = /* glsl */`
vec2 g2(vec2 i){float a=h12(i)*TAU;return vec2(cos(a),sin(a));}
vec3 gn(vec2 p){ // gradient noise with analytic derivative
  vec2 i=floor(p),f=fract(p);vec2 u=f*f*f*(f*(f*6.-15.)+10.),du=30.*f*f*(f*(f-2.)+1.);
  vec2 a=g2(i),b=g2(i+vec2(1,0)),c=g2(i+vec2(0,1)),d=g2(i+vec2(1,1));
  float va=dot(a,f),vb=dot(b,f-vec2(1,0)),vc=dot(c,f-vec2(0,1)),vd=dot(d,f-vec2(1,1));
  return vec3(va+u.x*(vb-va)+u.y*(vc-va)+u.x*u.y*(va-vb-vc+vd),
    a+u.x*(b-a)+u.y*(c-a)+u.x*u.y*(a-b-c+d)+du*(u.yx*(va-vb-vc+vd)+vec2(vb,vc)-va));}
// Directional gully noise: water runs down the local slope and carves branching channels.
vec3 gully(vec2 p,vec2 dir){
  vec2 ip=floor(p),fp=fract(p);vec3 va=vec3(0.);float wt=0.;
  for(int i=-2;i<=1;i++)for(int j=-2;j<=1;j++){
    vec2 o=vec2(i,j);vec2 h=h22(ip-o)*.5;vec2 pp=fp+o-h;float d=dot(pp,pp);float w=exp(-d*2.);wt+=w;
    float m=dot(pp,dir)*TAU;va+=vec3(cos(m),-sin(m)*(pp*0.+dir))*w;}
  return va/wt;}
`;

const noise3 = /* glsl */`
precision highp float; ${common}
in vec2 vUv; out vec4 o; uniform float uZ;
vec3 gh(vec3 i,float per,float s){i=mod(i,per);return normalize(h33(i+s*17.3)*2.-1.+1e-4);}
float perlin(vec3 p,float per,float s){p*=per;vec3 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
  #define G(x,y,z) dot(gh(i+vec3(x,y,z),per,s),f-vec3(x,y,z))
  return mix(mix(mix(G(0,0,0),G(1,0,0),u.x),mix(G(0,1,0),G(1,1,0),u.x),u.y),mix(mix(G(0,0,1),G(1,0,1),u.x),mix(G(0,1,1),G(1,1,1),u.x),u.y),u.z);}
float worley(vec3 p,float per){p*=per;vec3 i=floor(p),f=fract(p);float d=1.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 o=vec3(x,y,z);vec3 r=o+h33(mod(i+o,per)+7.)-f;d=min(d,dot(r,r));}
  return 1.-sqrt(d);}
float pf(vec3 p,float per,float s){float a=.5,r=0.;for(int i=0;i<5;i++){r+=a*perlin(p,per,s);per*=2.;a*=.5;}return r;}
void main(){vec3 p=vec3(vUv,uZ);
  float w=worley(p,4.)*.6+worley(p,8.)*.28+worley(p,16.)*.12;
  float hw=worley(p,12.)*.6+worley(p,24.)*.28+worley(p,40.)*.12;
  float a=sat(pf(p,4.,1.)*.95+.5);
  float pw=sat(remap(a,1.-w*1.05,1.,0.,1.)*.75+a*.25);
  o=vec4(mix(pw,w,.45),a,hw,sat(pf(p,3.,5.)*.95+.5));}`;

const tile2 = /* glsl */`
precision highp float; ${common}
in vec2 vUv; out vec4 o;
float vn(vec2 p,float per){p*=per;vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  #define V(x,y) h12(mod(i+vec2(x,y),per)+per)
  return mix(mix(V(0,0),V(1,0),f.x),mix(V(0,1),V(1,1),f.x),f.y);}
float wl(vec2 p,float per){p*=per;vec2 i=floor(p),f=fract(p);float d=1.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){vec2 q=vec2(x,y);vec2 r=q+h22(mod(i+q,per))-f;d=min(d,dot(r,r));}return sqrt(d);}
void main(){float a=.5,f=0.,r=0.,per=4.;for(int i=0;i<7;i++){float n=vn(vUv,per);f+=a*n;r+=a*(1.-abs(n*2.-1.));a*=.5;per*=2.;}
  o=vec4(f,r,wl(vUv,18.)*.65+wl(vUv,47.)*.35,vn(vUv,128.)*.5+vn(vUv,256.)*.5);}`;

// Heightfield: a sheltered bay, an island where the city will stand, and a wall of eroded peaks.
const height = /* glsl */`
precision highp float; ${common}${heightGLSL}
in vec2 vUv; out vec4 o; uniform float uSize;
float sm(float a,float b,float x){return smoothstep(a,b,x);}
void main(){
  vec2 p=(vUv-.5)*uSize;
  vec2 w=vec2(gn(p/210.).x,gn(p/210.+31.).x)*46.; vec2 q=p+w;
  // bay basin, opening to the ocean toward +x / -z
  float r=length((q-vec2(-10.,-95.))*vec2(1.,.82));
  float open=sm(-.25,.72,dot(normalize(q-vec2(-10.,-60.)+.01),normalize(vec2(.86,-.52))));
  float wall=sm(125.,400.,r)*(1.-open*.985);
  float back=sm(40.,-60.,p.y);                 // tallest behind the city
  float amp=mix(88.,168.,back)*wall;
  // ridged base
  vec3 n=vec3(0.);float a=1.,f=1./235.;for(int i=0;i<3;i++){vec3 g=gn(q*f+float(i)*9.1);n+=vec3(g.x*a,g.yz*a*f);a*=.42;f*=2.03;}
  float peak=sat(n.x*1.05+.52);
  float h=amp*(.04+peak*peak*.55+peak*.70); vec2 d=amp*n.yz*1.05;
  // erosion
  float er=0.;a=.5;f=1./64.;vec2 dir=vec2(d.y,-d.x)*1.15;float slope=sat(length(d)*1.35);vec3 e=vec3(0.);
  for(int i=0;i<6;i++){vec3 g=gully(q*f,dir+e.zy*vec2(1.,-1.)*1.6);e+=g*vec3(a,a,a);er+=g.x*a;a*=.52;f*=1.93;}
  float em=wall*slope;
  h+=er*em*mix(24.,36.,back);
  h+=(gn(p/19.).x*2.2+gn(p/8.).x*.8)*wall;
  // seabed, shore and low land
  float sea=-14.*(1.-sm(110.,300.,r))-24.*open*sm(60.,400.,r);
  h+=sea*(1.-wall);
  float isl=length((p-vec2(0.,-150.)+w*.35)*vec2(.72,1.))+gn(p/27.+5.).x*21.+gn(p/11.).x*7.;
  float island=3.1*(1.-sm(38.,66.,isl))+15.*(1.-sm(30.,88.,isl));
  h=mix(h,max(h,-14.+island),1.-wall);
  // foreground meadow: gentle dunes rising from the waterline near the origin
  float shore=p.y+gn(p/33.).x*13.+gn(p/11.).x*3.-abs(p.x)*.07;
  float land=sm(-34.,70.,shore)*8.6-3.35+(gn(p/14.).x*.95+gn(p/5.).x*.28)*sm(-8.,22.,shore);
  float side=sm(165.,60.,abs(p.x+10.))*sm(-75.,-25.,p.y);
  h=mix(h,max(land,h*.35+land*.65),side);
  h=min(h,195.);
  o=vec4(h,sat(er*.5+.5),wall,1.);}`;

const normalAO = /* glsl */`
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uH; uniform float uSize,uRes;
float H(vec2 u){return texture(uH,u).x;}
void main(){float e=1./uRes,s=uSize/uRes;
  vec2 g=vec2(H(vUv+vec2(e,0))-H(vUv-vec2(e,0)),H(vUv+vec2(0,e))-H(vUv-vec2(0,e)))/(2.*s);
  float h=H(vUv),ao=0.;
  for(int i=0;i<8;i++){float a=float(i)*.785398;vec2 d=vec2(cos(a),sin(a));float m=0.;
    for(int j=1;j<=6;j++){float t=float(j*j)*1.7;m=max(m,(H(vUv+d*t*e)-h)/(t*s));}
    ao+=1.-m/sqrt(1.+m*m);}
  o=vec4(g,ao/8.,texture(uH,vUv).y);}`;

// Divergence-free flow for the particles, baked so each one needs a single fetch.
const curlFS = /* glsl */`
precision highp float; precision highp sampler3D; in vec2 vUv; out vec4 o; uniform float uZ; uniform sampler3D tN3;
vec3 pot(vec3 p){vec3 s=vec3(0.);for(int i=0;i<8;i++){vec3 q=p+(vec3(i&1,(i>>1)&1,i>>2)-.5)*.008;s+=vec3(texture(tN3,q).g,texture(tN3,q+.37).a,texture(tN3,q.zxy+.71).g);}return s/8.;}
void main(){vec3 p=vec3(vUv,uZ);const float e=.016;vec3 dx=pot(p+vec3(e,0,0))-pot(p-vec3(e,0,0)),dy=pot(p+vec3(0,e,0))-pot(p-vec3(0,e,0)),dz=pot(p+vec3(0,0,e))-pot(p-vec3(0,0,e));
  o=vec4(vec3(dy.z-dz.y,dz.x-dx.z,dx.y-dy.x)/(2.*e),1.);}`;
// The nebula never changes shape, only its cavity and its light, so the expensive part is stored: raw density, cavity offset, wisps, optical depth to the star.
const nebDensityFS = /* glsl */`
precision highp float; precision highp sampler3D; in vec2 vUv; out vec4 o; uniform float uZ; uniform sampler3D tN3;
void main(){vec3 p=(vec3(vUv,uZ)-.5)*39.;vec3 w=(vec3(texture(tN3,p*.023+.13).g,texture(tN3,p*.023+.47).a,texture(tN3,p*.023+.81).g)-.5)*11.;
  vec3 q=p+w;float n=texture(tN3,q*.030).r;float g=texture(tN3,q*.062+.3).g;float fil=1.-abs(texture(tN3,q*.047+.6).a*2.-1.);
  float pil=texture(tN3,vec3(q.x*.060,q.y*.013+.3,q.z*.060)).g;pil=smoothstep(.44,.60,pil)*smoothstep(1.5,-3.5,p.y);
  float d=(n-.43)*1.5+(g-.5)*1.1+(fil*fil-.72)*.42+pil*.34+.12*smoothstep(1.,-7.,p.y);
  o=vec4(d,(g-.5)*7.+pil*1.5-n*2.5,texture(tN3,p*.05+.21).g,smoothstep(.62,.8,texture(tN3,p*.026+.5).a));}`;
const nebDepthFS = /* glsl */`
precision highp float; precision highp sampler3D; in vec2 vUv; out vec4 o; uniform float uZ; uniform sampler3D tD;
float d(vec3 p){vec4 s=texture(tD,p/39.+.5);float r=length(p);return clamp((s.x-.17)*3.6,0.,1.)*smoothstep(1.2,4.6,r+s.y)*smoothstep(19.,8.,r);}
void main(){vec3 c=vec3(vUv,uZ);vec3 p=(c-.5)*39.;float r=length(p);vec3 l=-p/max(r,1e-3);float L=min(r,5.),s=0.;for(int i=0;i<24;i++)s+=d(p+l*L*(float(i)+.7)/24.);o=vec4(texture(tD,c).xyz,s*L/24.);}`;

export const atmo = /* glsl */`
// Hillaire-style atmosphere, km. Slightly thicker ozone + softer Rayleigh than Earth: cream horizons, teal zenith.
const float RG=6360.,RT=6460.;
const vec3 bR=vec3(7.0,13.2,27.0)*1e-3,bO=vec3(1.10,1.90,.16)*1e-3;const float bM=4.6e-3,bMe=5.0e-3;
vec3 dens(float h){return vec3(exp(-h/8.),exp(-h/1.3),max(0.,1.-abs(h-25.)/15.));}
vec3 ext(vec3 d){return bR*d.x+bMe*d.y+bO*d.z;}
vec2 tUv(float r,float mu){float H=sqrt(RT*RT-RG*RG),rho=sqrt(max(r*r-RG*RG,0.));
  float d=max(0.,-r*mu+sqrt(max(r*r*(mu*mu-1.)+RT*RT,0.)));float dn=RT-r,dx=rho+H;return vec2((d-dn)/(dx-dn),rho/H);}
`;
const transm = /* glsl */`
precision highp float; ${common}${atmo}
in vec2 vUv; out vec4 o;
void main(){float H=sqrt(RT*RT-RG*RG),rho=H*vUv.y,r=sqrt(rho*rho+RG*RG);
  float dn=RT-r,dx=rho+H,d=dn+vUv.x*(dx-dn);float mu=d==0.?1.:clamp((H*H-rho*rho-d*d)/(2.*r*d),-1.,1.);
  vec3 t=vec3(0.);float ds=d/48.;for(int i=0;i<48;i++){float s=(float(i)+.5)*ds;t+=ext(dens(sqrt(r*r+s*s+2.*r*mu*s)-RG))*ds;}
  o=vec4(exp(-t),1.);}`;

export function bake(renderer, q) {
  const out = {};
  const N3 = q.noise3;
  const t3 = new THREE.WebGL3DRenderTarget(N3, N3, N3, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
  t3.texture.wrapS = t3.texture.wrapT = t3.texture.wrapR = THREE.RepeatWrapping;
  const p3 = new Pass(noise3, { uZ: { value: 0 } });
  for (let i = 0; i < N3; i++) { p3.u.uZ.value = (i + .5) / N3; p3.render(renderer, t3, i); }
  out.noise3 = t3.texture;
  const vol3 = (n, wrap, fs, u) => { const t = new THREE.WebGL3DRenderTarget(n, n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); t.texture.wrapS = t.texture.wrapT = t.texture.wrapR = wrap; const p = new Pass(fs, { uZ: { value: 0 }, tN3: { value: t3.texture }, ...u }); for (let i = 0; i < n; i++) { p.u.uZ.value = (i + .5) / n; p.render(renderer, t, i); } return t.texture; };
  out.curl3 = vol3(64, THREE.RepeatWrapping, curlFS, {});
  const nn = N3 > 100 ? 128 : 96; const nd = vol3(nn, THREE.ClampToEdgeWrapping, nebDensityFS, {}); out.nebula3 = vol3(nn, THREE.ClampToEdgeWrapping, nebDepthFS, { tD: { value: nd } }); nd.dispose?.();

  const rep = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping };
  const t2 = rt(512, 512, { ...rep, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });
  new Pass(tile2, {}).render(renderer, t2); out.tile = t2.texture;

  const R = q.height;
  const hr = rt(R, R, { type: THREE.FloatType });
  const ph = new Pass(height, { uSize: { value: WORLD } }); ph.render(renderer, hr); out.height = hr.texture;
  const nr = rt(R, R, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });
  new Pass(normalAO, { uH: { value: hr.texture }, uSize: { value: WORLD }, uRes: { value: R } }).render(renderer, nr); out.normal = nr.texture;

  // CPU copy for placing trees, towers, figures and keeping the camera above ground
  const C = 800, cr = rt(C, C, { type: THREE.FloatType }); ph.render(renderer, cr);
  const buf = new Float32Array(C * C * 4); renderer.readRenderTargetPixels(cr, 0, 0, C, C, buf); cr.dispose();
  out.heightAt = (x, z) => {
    const u = Math.min(C - 1.001, Math.max(0, (x / WORLD + .5) * C - .5)), v = Math.min(C - 1.001, Math.max(0, (z / WORLD + .5) * C - .5));
    const i = u | 0, j = v | 0, fx = u - i, fy = v - j, g = (a, b) => buf[(b * C + a) * 4];
    return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy;
  };
  const tr = rt(256, 64); new Pass(transm, {}).render(renderer, tr); out.transmittance = tr.texture;
  renderer.setRenderTarget(null);
  return out;
}
