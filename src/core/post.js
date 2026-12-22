import * as THREE from 'three';
import { Pass, rt } from './pass.js';
import { common } from '../glsl/common.js';
const V = v => ({ value: v });
const H = `precision highp float; ${common} in vec2 vUv; out vec4 o;\n`;

export const compositeFS = H + /* glsl */`uniform sampler2D tA,tVol,tDepth;uniform vec2 uLow;
float lz(float d){return 1./(1.-d+1e-6);}
void main(){vec4 c=texture(tA,vUv);float z=lz(texture(tDepth,vUv).x);vec4 v=vec4(0.);float w=0.;vec2 p=vUv*uLow,b=floor(p)+.5,f=p-b; // joint-bilateral 3x3 upsample of the fog, wide enough to dissolve the ray jitter
  for(int i=0;i<9;i++){vec2 k=vec2(i%3,i/3)-1.;vec2 u=(b+k)/uLow;float q=lz(texture(tDepth,u).x);vec2 e=k-f;float bi=exp(-dot(e,e)*1.1);float g=(bi+.002)/(.03+abs(q-z)/z);v+=texture(tVol,u)*g;w+=g;}v/=w;
  o=vec4(c.rgb*v.a+v.rgb,1.);}`;

const mixFS = H + `uniform sampler2D tA,tB;uniform float uK,uEA,uEB;void main(){vec3 a=min(max(texture(tA,vUv).rgb,0.),2e4)*uEA,b=min(max(texture(tB,vUv).rgb,0.),2e4)*uEB;float l=luma(b);float k=uK<=0.?0.:uK>=1.?1.:smoothstep(0.,1.,uK*1.5-.25+(l/(1.+l)-.5)*.5);o=vec4(mix(a,b,k),1.);}`;

// Single-pass scatter-as-gather bokeh with occlusion-aware CoC.
const dofFS = H + /* glsl */`uniform sampler2D tA,tDepth;uniform vec2 uTx;uniform float uNear,uFar,uFocus,uAper,uMax,uFrame;
float Z(vec2 u){float d=texture(tDepth,u).x*2.-1.;return 2.*uNear*uFar/(uFar+uNear-d*(uFar-uNear));}
float coc(float z){return clamp(uAper*abs(z-uFocus)/max(z,.02),0.,1.)*uMax;}
void main(){float z=Z(vUv);float cs=coc(z);vec3 c=min(texture(tA,vUv).rgb,vec3(60.));float n=1.,r=.7;float a=ign(gl_FragCoord.xy,uFrame)*TAU;float big=cs;
  for(int i=0;i<44;i++){if(r>uMax)break;vec2 u=vUv+vec2(cos(a),sin(a))*uTx*r;vec3 s=min(texture(tA,u).rgb,vec3(60.));float sz=Z(u);float q=coc(sz);if(sz>z)q=clamp(q,0.,cs*2.);float m=smoothstep(r-.6,r+.6,q);c+=mix(c/n,s,m);big=max(big,q*m);n+=1.;a+=2.39996323;r+=.95/r*uMax*.168;}
  o=vec4(c/n,sat(big/2.));}`;
const dofMixFS = H + `uniform sampler2D tA,tB;void main(){vec4 b=texture(tB,vUv);o=vec4(mix(texture(tA,vUv).rgb,b.rgb,smoothstep(.25,.9,b.a)),1.);}`;

const downFS = H + /* glsl */`uniform sampler2D tA;uniform vec2 uTx;uniform float uFirst;
vec3 S(vec2 d){vec3 c=min(texture(tA,vUv+d*uTx).rgb,vec3(400.));return c;}
void main(){vec3 a=S(vec2(-2,2)),b=S(vec2(0,2)),c=S(vec2(2,2)),d=S(vec2(-2,0)),e=S(vec2(0)),f=S(vec2(2,0)),g=S(vec2(-2,-2)),h=S(vec2(0,-2)),i=S(vec2(2,-2)),j=S(vec2(-1,1)),k=S(vec2(1,1)),l=S(vec2(-1,-1)),m=S(vec2(1,-1));
  vec3 g0=(a+b+d+e)*.25,g1=(b+c+e+f)*.25,g2=(d+e+g+h)*.25,g3=(e+f+h+i)*.25,g4=(j+k+l+m)*.25;
  if(uFirst>.5){float w0=.125/(1.+luma(g0)*.25),w1=.125/(1.+luma(g1)*.25),w2=.125/(1.+luma(g2)*.25),w3=.125/(1.+luma(g3)*.25),w4=.5/(1.+luma(g4)*.25);o=vec4((g0*w0+g1*w1+g2*w2+g3*w3+g4*w4)/(w0+w1+w2+w3+w4),1.);}
  else o=vec4((g0+g1+g2+g3)*.125+g4*.5,1.);}`;
const upFS = H + /* glsl */`uniform sampler2D tA,tB;uniform vec2 uTx;uniform float uR;
void main(){vec3 s=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){float w=(x==0?2.:1.)*(y==0?2.:1.);s+=texture(tB,vUv+vec2(x,y)*uTx).rgb*w;}o=vec4(mix(texture(tA,vUv).rgb,s/16.,uR),1.);}`;

const finalFS = H + /* glsl */`
uniform sampler2D tA,tBloom,tStreak;uniform vec2 uRes,uSrc;uniform float uBloom,uFlash,uFade,uWarp,uCA,uGrain,uVig,uSat,uFrame,uAnam,uContrast;uniform vec3 uLift,uGain;uniform vec2 uWC;
// ACES (Hill fit) with a little of the original hue kept in the highlights, so plasma stays plasma-coloured.
vec3 aces(vec3 v){const mat3 A=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
  v=A*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);return max(B*v,0.);}
vec3 src(vec2 u){return texture(tA,u).rgb;}
void main(){vec2 q=vUv-.5;float r2=dot(q,q);vec3 c;
  if(uWarp>.002){vec3 s=vec3(0.);float j=ign(gl_FragCoord.xy,uFrame);for(int i=0;i<12;i++){float k=(float(i)+j)/12.;vec2 u=mix(vUv,uWC,k*uWarp*.24);float ab=uWarp*.012*k;s+=vec3(src(mix(u,uWC,ab)).r,src(u).g,src(mix(u,uWC,-ab)).b);}c=s/12.;}
  else{vec2 d=q*r2*uCA*.0065;c=vec3(src(vUv-d).r,src(vUv).g,src(vUv+d).b);
    vec2 t=1./uSrc;vec3 n=src(vUv+vec2(t.x,0)),s=src(vUv-vec2(t.x,0)),e=src(vUv+vec2(0,t.y)),w=src(vUv-vec2(0,t.y));vec3 mn=min(c,min(min(n,s),min(e,w))),mx=max(c,max(max(n,s),max(e,w)));vec3 sh=c+(c*4.-n-s-e-w)*.16;c=clamp(sh,mn,mx);}
  vec3 b=texture(tBloom,vUv).rgb;c=mix(c,b,uBloom);c+=texture(tStreak,vUv).rgb*vec3(.55,.72,1.)*uAnam;
  c*=1.-uVig*smoothstep(.10,.62,r2*1.15);c=c*uGain;c+=vec3(1.,.96,.90)*uFlash*uFlash*24.;
  c*=1.15;float pk=max(c.r,max(c.g,c.b));vec3 a=aces(c),k=c/max(pk,1e-5)*max(a.r,max(a.g,a.b));c=mix(a,k,.30);c=pow(sat(c),vec3(uContrast/2.2));float l=luma(c);c=max(mix(vec3(l),c,uSat),0.);c+=uLift*(1.-c)*(1.-c);
  float g=(h12(gl_FragCoord.xy+fract(uFrame*.6180339)*917.)+h12(gl_FragCoord.xy*1.31+fract(uFrame*.754877)*613.)-1.);c+=g*uGrain*(.35+.65*(1.-sat(l*1.5)));
  o=vec4(sat(c)*uFade,1.);}`;
const streakFS = H + `uniform sampler2D tA;uniform vec2 uD;void main(){vec3 s=vec3(0.);float w=0.;for(int i=-10;i<=10;i++){float k=exp(-float(i*i)*.028);vec3 c=texture(tA,vUv+vec2(uD.x*float(i),0.)).rgb;s+=max(c-uD.y,0.)*k;w+=k;}o=vec4(s/w,1.);}`;

export class Post {
  constructor() {
    this.comp = new Pass(compositeFS, { tA: V(null), tVol: V(null), tDepth: V(null), uLow: V(new THREE.Vector2()) });
    this.mix = new Pass(mixFS, { tA: V(null), tB: V(null), uK: V(0), uEA: V(1), uEB: V(1) });
    this.dof = new Pass(dofFS, { tA: V(null), tDepth: V(null), uTx: V(new THREE.Vector2()), uNear: V(.03), uFar: V(3000), uFocus: V(5), uAper: V(0), uMax: V(12), uFrame: V(0) });
    this.dofMix = new Pass(dofMixFS, { tA: V(null), tB: V(null) });
    this.down = new Pass(downFS, { tA: V(null), uTx: V(new THREE.Vector2()), uFirst: V(0) });
    this.up = new Pass(upFS, { tA: V(null), tB: V(null), uTx: V(new THREE.Vector2()), uR: V(.6) });
    this.streak = new Pass(streakFS, { tA: V(null), uD: V(new THREE.Vector2()) });
    this.final = new Pass(finalFS, { tA: V(null), tBloom: V(null), tStreak: V(null), uRes: V(new THREE.Vector2()), uSrc: V(new THREE.Vector2()), uBloom: V(.1), uFlash: V(0), uFade: V(1), uWarp: V(0), uCA: V(1), uGrain: V(.03), uVig: V(.5), uSat: V(1.1), uFrame: V(0), uAnam: V(.1), uContrast: V(1.1), uLift: V(new THREE.Vector3()), uGain: V(new THREE.Vector3(1, 1, 1)), uWC: V(new THREE.Vector2(.5, .5)) });
    this.rts = [];
  }
  resize(w, h, samples) {
    this.rts.forEach(r => { r.depthTexture?.dispose(); r.dispose(); }); this.rts = []; const mk = (a, b, o) => { const r = rt(a, b, o); this.rts.push(r); return r; };
    const depth = () => { const d = new THREE.DepthTexture(w, h, THREE.FloatType); d.minFilter = d.magFilter = THREE.NearestFilter; return d; };
    this.w = w; this.h = h;
    this.main = mk(w, h, { depthBuffer: true, samples, depthTexture: depth() });
    this.compRT = mk(w, h); this.mixRT = mk(w, h); this.dofRT = mk(w / 2, h / 2); this.dofOut = mk(w, h);
    this.vol = mk(w * .42, h * .42); this.refl = mk(w / 2, h / 2, { depthBuffer: true });
    this.comp.u.uLow.value.set(this.vol.width, this.vol.height); this.dn = []; this.upR = [];
    let a = w, b = h; for (let i = 0; i < 7; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.dn.push(mk(a, b)); if (i < 6) this.upR.push(mk(a, b)); } this.stk = [mk(w / 4, h / 4), mk(w / 4, h / 4), mk(w / 4, h / 4)];
  }
  run(r, src, S, frame, W, H) { // src: exposed HDR texture
    let t = src; const D = this.down, U = this.up;
    for (let i = 0; i < this.dn.length; i++) { D.u.tA.value = t; D.u.uTx.value.set(1 / (i ? this.dn[i - 1].width : this.w), 1 / (i ? this.dn[i - 1].height : this.h)); D.u.uFirst.value = i ? 0 : 1; D.render(r, this.dn[i]); t = this.dn[i].texture; }
    let b = this.dn[6].texture, bw = this.dn[6]; for (let i = 5; i >= 0; i--) { U.u.tA.value = this.dn[i].texture; U.u.tB.value = b; U.u.uTx.value.set(1 / bw.width, 1 / bw.height); U.u.uR.value = .62; U.render(r, this.upR[i]); b = this.upR[i].texture; bw = this.upR[i]; }
    if (S.anam > .001) { let q = this.dn[1].texture; [[1, 2.2], [4, 0], [13, 0]].forEach(([k, th], i) => { this.streak.u.tA.value = q; this.streak.u.uD.value.set(k / this.stk[0].width, th); this.streak.render(r, this.stk[i]); q = this.stk[i].texture; }); }
    const f = this.final.u; f.tA.value = src; f.tBloom.value = b; f.tStreak.value = this.stk[2].texture; f.uRes.value.set(W, H); f.uSrc.value.set(this.w, this.h); f.uFrame.value = frame;
    f.uBloom.value = S.bloom; f.uFlash.value = S.flash; f.uFade.value = S.fade; f.uWarp.value = S.warp; f.uCA.value = S.ca; f.uGrain.value = S.grain; f.uVig.value = S.vig; f.uSat.value = S.sat; f.uAnam.value = S.anam; f.uContrast.value = S.contrast;
    f.uLift.value.set(S.liftR, S.liftG, S.liftB); f.uGain.value.set(S.gainR, S.gainG, S.gainB); this.final.render(r, null);
  }
}
