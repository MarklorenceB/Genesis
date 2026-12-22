import * as THREE from 'three';
import { GRID, PARK, BRIDGE } from '../surface/geometry.js';
import { Pass, rt } from '../core/pass.js';
import { common } from '../glsl/common.js';

export const GC = new THREE.Vector3(-11, -0.5, -7);   // galactic centre; the origin sits inside a spiral arm
export const PP = new THREE.Vector3(34, 0, 0);        // planet position; its star is at the origin
export const PR = 2.5;                                // planet radius
export const RINGN = new THREE.Vector3(0.30, 0.92, 0.24).normalize();
export const CITY = new THREE.Vector3(0, 3, -150);
export const FIRE = new THREE.Vector3(1.2, 0, 21);

const MODES = 44;
// Gaussian random field for the Zel'dovich approximation: P(k)-shaped plane waves in a periodic box.
function grf(L) {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const k = [], a = [];
  for (let i = 0; i < MODES; i++) {
    let v, m; do { v = [rnd(), rnd(), rnd()].map(x => Math.round((x * 2 - 1) * 6)); m = Math.hypot(...v); } while (m < 1 || m > 6.2);
    k.push(new THREE.Vector4(...v.map(x => x * 2 * Math.PI / L), rnd() * 6.2832));
    a.push(1.55 * Math.pow(m, -0.95) * (0.6 + 0.8 * rnd()));
  }
  return { k, a };
}

const rndFn = /* glsl */`uvec4 pcg(uvec4 v){v=v*1664525u+1013904223u;v.x+=v.y*v.w;v.y+=v.z*v.x;v.z+=v.x*v.y;v.w+=v.y*v.z;v^=v>>16u;v.x+=v.y*v.w;v.y+=v.z*v.x;v.z+=v.x*v.y;v.w+=v.y*v.z;return v;}
vec4 rnd(uint id,uint s){return vec4(pcg(uvec4(id,s,id^77u,s*31u)))*(1./4294967296.);}
`;

const webBake = /* glsl */`
precision highp float; precision highp int; in vec2 vUv; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform float uN; uniform vec4 uK[${MODES}]; uniform float uAk[${MODES}];
${rndFn}
void main(){ivec2 ip=ivec2(gl_FragCoord.xy);uint id=uint(ip.y)*uint(uN)+uint(ip.x);vec3 q=(rnd(id,1u).xyz-.5)*66.,s=vec3(0.);float xx=0.,yy=0.,zz=0.,xy=0.,xz=0.,yz=0.;
  for(int i=0;i<${MODES};i++){vec3 k=uK[i].xyz;float kl=length(k);vec3 n=k/kl;float ph=dot(k,q)+uK[i].w;float A=uAk[i];
    s+=n*A*sin(ph);float c=A*kl*cos(ph);xx+=c*n.x*n.x;yy+=c*n.y*n.y;zz+=c*n.z*n.z;xy+=c*n.x*n.y;xz+=c*n.x*n.z;yz+=c*n.y*n.z;}
  float i2=xx*yy+yy*zz+xx*zz-xy*xy-xz*xz-yz*yz,i3=xx*(yy*zz-yz*yz)-xy*(xy*zz-yz*xz)+xz*(xy*yz-yy*xz);
  o0=vec4(s,xx+yy+zz);o1=vec4(i2,i3,0.,1.);}`;

const sim = /* glsl */`
precision highp float; precision highp int; precision highp sampler3D; ${common}
in vec2 vUv; layout(location=0) out vec4 oPos; layout(location=1) out vec4 oCol;
uniform float uN,uT; uniform int uA,uB; uniform float uMix;
uniform float uBang,uWeb,uFall,uSwarm,uTraffic,uCount,uFireAmt,uSpore,uLaunch,uMolten,uDim;
uniform sampler2D uText,uOff; uniform sampler3D tN3,tC3; uniform float uHalf; uniform vec3 uGC,uPP,uRN,uCityP,uFireP,uCam,uFwd;
uniform float uPR,uTextA;
uniform sampler2D tW0,tW1;
${rndFn}vec3 dirS(vec2 u){float z=u.x*2.-1.,a=u.y*TAU,r=sqrt(max(0.,1.-z*z));return vec3(r*cos(a),z,r*sin(a));}
vec3 curl(vec3 p){return texture(tC3,p).xyz;}
void basis(vec3 n,out vec3 a,out vec3 b){a=normalize(cross(n,abs(n.y)<.99?vec3(0,1,0):vec3(1,0,0)));b=cross(n,a);}
struct P{vec3 p;float s;vec3 c;}; // position, world size, HDR colour*alpha

P sOne(vec4 a,vec4 b){P o;vec3 d=dirS(a.xy);o.p=d*pow(a.z,2.)*.02;o.s=.004;o.c=vec3(0.);return o;}

P sBang(vec4 a,vec4 b){P o;vec3 d=dirS(a.xy);float t=uBang;
  float lump=texture(tN3,d*.55+.5).g*1.15+texture(tN3,d*1.6).b*.55;     // Rayleigh-Taylor fingers
  float v=mix(.22,1.,pow(a.z,.55))*mix(.45,1.35,lump);
  float R=1.9*exp(9.6*t)*(1.-exp(-t*70.));R=R/(1.+R/90.);float run=step(.80,a.z);o.p=d*mix(v,1.05+.55*b.x*b.x,run)*R*1.15;
  o.p+=curl(o.p*.022+.1)*t*5.;
  float T=1500.+9000.*exp(-t*7.)*b.x+1600.*exp(-t*2.)*(1.-a.z);
  o.c=blackbody(T)*mix(.05*smoothstep(.16,.34,t),.55*exp(-t*4.)+.03,run)*(.25+b.x*b.x*1.6); o.s=mix(.045,.012+.16*t,run)*(.5+b.y*b.y); o.c*=smoothstep(0.,.012,t);return o;}

P sText(vec4 a,vec4 b,vec2 uv){P o;vec4 q=texelFetch(uText,ivec2(a.x*511.99,a.y*511.99),0);
  float vis=step(b.w,.72);
  o.p=vec3(q.xy*uTextA,(b.y-.5)*.55); vec3 c=curl(o.p*.03+vec3(0,0,uT*.012));o.p+=c*.020*(1.+9.*step(.93,b.x)*b.z);
  float hot=exp(-abs(sin(uT*.35)*15.-q.x*uTextA)*.16);
  o.c=mix(blackbody(2500.+b.x*2200.),vec3(1.,.93,.84),.35)*(.040+.16*pow(b.z,6.)+hot*.05);o.s=.026;
  if(vis<.5){vec3 d=dirS(a.xy);o.p=d*(16.+34.*pow(a.z,.6));o.p+=curl(o.p*.02)*2.;o.c=blackbody(1900.+b.x*2400.)*.12*b.y;o.s=.045;}
  return o;}

// Zel'dovich approximation: x = q + D(t) * s(q). Density from the deformation tensor.
// The mode sum depends only on where a particle was born, so it is done once (webBake) and only D(t) runs per frame:
// det(I + D M) = 1 + D tr(M) + D^2 I2 + D^3 det(M), exactly.
P sWeb(vec4 a,vec4 b){P o;vec3 q=(a.xyz-.5)*66.;ivec2 ip=ivec2(gl_FragCoord.xy);vec4 w0=texelFetch(tW0,ip,0);vec2 w1=texelFetch(tW1,ip,0).xy;
  float D=uWeb*1.5;o.p=q+D*w0.xyz;
  float rho=1./(abs(1.+D*(w0.w+D*(w1.x+D*w1.y)))+.035);float l=log(1.+rho);
  float node=smoothstep(1.2,3.2,l);
  vec3 cold=vec3(.10,.17,.62),warm=vec3(.95,.34,.16),hot=vec3(1.,.80,.56);
  o.c=mix(mix(cold,warm,smoothstep(.55,1.7,l)),hot,node)*(.018+.045*l*l+1.1*node*pow(b.x,6.));
  float e=length(o.p)/37.;o.c*=1.-smoothstep(.72,1.05,e);
  o.s=.032+.09*node*pow(b.x,10.);return o;}

// Lin-Shu kinematic density wave: nested precessing ellipses, so arms persist without winding up.
P sGalaxy(vec4 a,vec4 b){P o;float r,h;vec3 c;float t=uT*.35;
  if(b.w<.17){ // bulge, Plummer sphere
    r=1.5/sqrt(pow(max(a.x,.0001),-.6667)-1.+.04);r=min(r,9.);vec3 d=dirS(a.yz);d.y*=.62;o.p=d*r;float w=t/(1.+r*.5);o.p.xz*=rot(w);
    c=blackbody(3300.+b.x*1500.)*(.10+.4*pow(b.y,8.));o.s=.03;
  } else {
    r=-6.6*log(1.-a.x*.985); float th=a.y*TAU+t*2.4/(1.+r*.32);
    float ex=mix(.84,.74,smoothstep(2.,14.,r)); vec2 e=vec2(cos(th),sin(th)*ex)*r; e*=rot(-r*.235-1.15);
    h=(a.z-.5)*(b.x-.5)*(1.1+r*.018)*1.4; o.p=vec3(e.x,h,e.y);
    float ph=th*2.; float crest=pow(max(.5-.5*cos(ph),0.),1.6); // near minor axis: orbits crowd into arms
    float n=texture(tN3,o.p*.045).g; o.p.xz+=(vec2(texture(tN3,o.p*.09+.3).g,texture(tN3,o.p*.09+.6).g)-.5)*3.6;
    float young=crest*smoothstep(1.5,5.,r)*smoothstep(.42,.62,n);
    c=mix(blackbody(4200.+b.x*2600.),blackbody(9000.+b.x*14000.),sat(young*1.5));
    c*=.045+.10*crest+.9*young*pow(b.y,7.);
    if(b.z>.978&&young>.12){c=vec3(1.,.20,.32)*.85;o.s=.10;}else o.s=.026+.07*pow(b.y,24.);
    c*=1.-smoothstep(24.,31.,r)*.9;
  }
  if(b.w>.985){vec3 d=dirS(a.xy);o.p=d*(14.+34.*a.z);c=blackbody(4000.+9000.*b.x)*.3*b.y;}
  o.c=c;o.p+=uGC;return o;}

P sNebula(vec4 a,vec4 b){P o;vec3 d=dirS(a.xy);float r=17.*pow(a.z,.42);o.p=d*r;
  if(b.w<.012){o.p=d*(4.+30.*a.z);o.c=blackbody(4200.+b.x*b.x*20000.)*(.10+2.2*pow(b.y,9.));o.s=.016+.035*pow(b.y,9.);return o;}
  vec3 c1=curl(o.p*.035+vec3(uT*.0022));o.p+=c1*2.3;o.p+=curl(o.p*.09)*.7;
  float n=texture(tN3,o.p*.055).r;
  float near=exp(-dot(o.p,o.p)*.02);
  o.c=mix(vec3(.75,.20,.18),vec3(.32,.62,.70),near)*.034*(.3+n)*(.4+b.x*1.2)*step(b.w,.6);o.s=.018+.02*b.y;return o;}

P sDisc(vec4 a,vec4 b){P o;
  if(b.w>.965){float z=pow(a.z,.8)*20.*(b.x>.5?1.:-1.);float an=a.y*TAU+z*.7-uT*2.2;float w=(.05+abs(z)*.026)*(.25+a.x);o.p=vec3(cos(an)*w,z*fract(a.x*7.+uT*.09)+.0,sin(an)*w);
    o.c=vec3(.42,.70,1.)*.30*exp(-abs(o.p.y)*.20);o.s=.016;return o;}
  float r=1.7+43.*pow(a.x,1.15);
  float gap=1.-.93*exp(-pow((r-8.)/.8,2.))-.93*exp(-pow((r-16.5)/1.3,2.))-.95*exp(-pow((r-34.)/2.9,2.));
  float th=a.y*TAU+uT*3.6*pow(r,-1.5)*3.;
  float sp=.5+.5*cos(2.*th*0.+2.*(a.y*TAU)-3.2*log(r)*3.);
  float H=.028*pow(r,1.22);float g=(a.z+b.x+b.y-1.5)*.95;o.p=vec3(cos(th)*r,g*H,sin(th)*r);
  o.p.y+=(texture(tN3,vec3(o.p.xz*.03,.2)).g-.5)*r*.05;
  float T=600.+5600.*pow(r,-.62);o.c=blackbody(T)*mix(.05,.62,exp(-r*.13))*(.35+.65*sp)*gap*(.35+b.z);
  o.s=.016+.030*pow(b.y,9.);return o;}

P sRing(vec4 a,vec4 b){P o;vec3 u,v;basis(uRN,u,v);
  if(b.w<.70){float r=uPR*mix(1.42,2.45,sqrt(a.x));float th=a.y*TAU+uT*.9*pow(r,-1.5);
    float dn=.35+.65*smoothstep(.35,.6,texture(tN3,vec3(r*.42,.13,.77)).g);dn*=1.-.96*smoothstep(.06,.0,abs(r/uPR-2.02));
    o.p=uPP+(u*cos(th)+v*sin(th))*r+uRN*(b.x-.5)*.014;
    vec3 L=normalize(-uPP);vec3 q=o.p-uPP;float al=dot(q,L);float sh=al<0.?smoothstep(uPR*.97,uPR*1.03,length(q-L*al)):1.;
    o.c=mix(vec3(.80,.68,.55),vec3(.70,.74,.78),b.z)*.13*dn*sh*(.3+b.y*1.4);o.s=.0045+.009*pow(b.z,16.);
  } else if(b.w<.86){ // infall: accreting spiral feeding the molten world
    float f=fract(a.z+uT*.05);float r=uPR*(1.0+3.4*(1.-f)*(1.-f));float th=a.y*TAU+9./(.4+r-uPR+.6)+uT*.1;
    o.p=uPP+(u*cos(th)+v*sin(th))*r+uRN*(b.x-.5)*.5*(r-uPR);o.c=blackbody(1500.+2600.*f)*uMolten*.35;o.s=.010;
  } else {vec3 d=dirS(a.xy);o.p=d*(60.+30.*a.z);o.c=blackbody(3500.+b.x*9000.)*.7*pow(b.y,5.);o.s=.05;}
  return o;}

P sSpore(vec4 a,vec4 b){P o;o.c=vec3(0.);o.s=.003;
  vec3 box=vec3(30.,9.,30.);
  if(b.w<.0125){vec3 q=a.xyz*box+vec3(uT*.16,sin(uT*.2+b.x*9.)*.12,uT*.06);vec3 c=uCam+uFwd*9.;o.p=mod(q-c,box)-box*.5+c;
    o.p+=curl(o.p*.03+uT*.003)*.5;o.p.y=max(o.p.y,-.0)+.1;
    float bl=pow(.5+.5*sin(uT*(.6+b.y)+b.x*60.),3.);
    o.c=mix(vec3(1.,.72,.36),vec3(.55,.95,.80),step(.78,b.z))*uSpore*(.10+bl)*1.2;o.s=.004+.008*b.y*b.y;}
  else if(b.w<.0138){float f=fract(a.z+uT*(.10+.1*b.x));vec3 q=vec3((a.x-.5)*.10,f*f*2.2+f*1.6,(a.y-.5)*.10);q+=(curl(vec3(a.xy*.2,f*.25+uT*.02))*.42)*f;
    o.p=uFireP+q;o.c=blackbody(1300.+900.*(1.-f))*(1.-f)*uFireAmt*2.6*(.3+b.y);o.s=.0035+.004*b.z;}
  else {o.p=uCam+vec3(0,-50.,0);}
  return o;}

// Traffic on the street grid: headlamps coming, tail lamps going.
P sCity(vec4 a,vec4 b){P o;o.c=vec3(0.);o.s=.05;
  if(b.w<.036){bool br=b.w>=.030;float car=floor(a.x*2600.);vec4 h=vec4(h11(car+.5),h11(car*1.31+7.),h11(car*.73+19.),h11(car*2.17+31.));bool av=h.x<.5;float dir=h.y<.5?-1.:1.;float busy=.35+.65*h11(floor(h.z*8.)+(av?3.:40.));
    float line=(floor(h.z*8.)-3.5)*(av?${GRID.u.toFixed(3)}:${GRID.v.toFixed(3)});float lane=(av?.34:.25)+(av?.48:.34)*step(.5,fract(h.z*37.));float s=(fract(h.w+dir*uT*(.012+.006*fract(h.y*13.))*(.6+.6*busy))-.5)*96.;
    vec2 q=av?vec2(line-dir*lane,s):vec2(s,line+dir*lane);vec2 fw=av?vec2(0.,dir):vec2(dir,0.);float side=a.y<.5?-1.:1.;float c=${Math.cos(GRID.a).toFixed(5)},n=${Math.sin(GRID.a).toFixed(5)};
    float lift=0.,ok=1.;if(br){float f=fract(h.w+dir*uT*.0105);q=vec2(mix(${BRIDGE.u0.toFixed(1)},${BRIDGE.u1.toFixed(1)},f),${BRIDGE.v.toFixed(2)}-dir*(.24+.36*step(.5,fract(h.z*37.))));fw=vec2(-dir,0.);lift=.33+3.2*sin(PI*f);ok=smoothstep(0.,.02,f)*smoothstep(1.,.98,f);}else{vec2 pk=abs(q-vec2(${PARK.u.toFixed(2)},${PARK.v.toFixed(2)}));if(pk.x<${(PARK.hu+.5).toFixed(2)}&&pk.y<${(PARK.hv+.4).toFixed(2)})ok=0.;}
    vec2 F=vec2(c*fw.x-n*fw.y,n*fw.x+c*fw.y),w=vec2(c*q.x-n*q.y,n*q.x+c*q.y)+vec2(-F.y,F.x)*side*.075;vec3 P0=uCityP+vec3(w.x,1.24+lift,w.y);float face=dot(F,normalize(uCam.xz-P0.xz));P0.xz+=F*.20*sign(face);
    float on=ok*step(h11(car+91.),br?.8:busy)*step(h11(car+57.),uTraffic)*(br?1.:smoothstep(33.,30.,length(w*vec2(.72,1.05))));o.p=P0;o.c=(face>0.?vec3(1.,.90,.74)*(.5+1.6*pow(face,3.)):vec3(1.,.05,.02)*.75)*uTraffic*on*2.8;o.s=.058;if(on<.01)o.p=uCam+vec3(0.,-90.,0.);}
  else if(b.w<.36){ // the ascent
    float f=fract(a.z+uT*(.03+.05*b.y));float w=.12+1.1*pow(1.-f,8.);float an=a.y*TAU+f*34.;o.p=uCityP+vec3(cos(an)*w,87.+f*f*690.,sin(an)*w);
    o.c=vec3(1.,.80,.52)*uLaunch*.75*(1.-f*.4)*smoothstep(0.,.12,f);o.s=.05+f*.3;}
  else if(b.w<.42){ // shore fires, first one then hundreds
    float g=step(floor(a.x*150.)/150.,uCount);float id=floor(a.x*150.);vec2 h=h22(vec2(id,3.));float an=h.x*TAU;float R=20.+30.*sqrt(h.y);
    vec3 q=vec3(cos(an)*R*1.25,1.2,sin(an)*R);float f=fract(a.z+uT*(.4+b.y*.4));q+=vec3((b.x-.5)*.35,f*1.0,(b.y-.5)*.35);
    o.p=uCityP+q;o.c=blackbody(1900.-500.*f)*g*(1.-f)*1.1*(1.-smoothstep(0.,.35,uTraffic));o.s=.08;}
  else o.p=uCam+vec3(0,-90.,0);
  P f=sSpore(a,b);if(b.w<.0138&&uSpore+uFireAmt>0.)return f;
  return o;}

// Dyson swarm: tilted orbital shells harvesting the star, fed by a river of light from the planet.
P sSwarm(vec4 a,vec4 b){P o;
  if(b.w<.13){float f=fract(a.x+uT*.035);vec3 s=uPP,e=vec3(0.);vec3 m=mix(s,e,f);float an=f*9.+a.y*.6;float w=(.5-abs(f-.5))*3.4;m+=vec3(0.,cos(an)*w*.6+sin(f*PI)*3.,sin(an)*w)+(a.xyz-.5)*(.25+w*.16);
    o.p=m;o.c=vec3(1.,.76,.46)*.36*smoothstep(0.,.12,f)*smoothstep(1.,.9,f);o.s=.018;return o;}
  float sh=floor(b.x*9.);vec3 n=normalize(vec3(h11(sh+1.)-.5,.55*(h11(sh+5.)+.25),h11(sh+9.)-.5)),u,v;basis(n,u,v);
  float R=mix(2.6+sh*.42,1.45+sh*.07,uSwarm*uSwarm);float cl=(floor(a.x*220.)+.5)/220.+(a.y-.5)*.0028;float th=cl*TAU+uT*(sh>4.?1.:-1.)*1.1*pow(R,-1.5);
  o.p=(u*cos(th)+v*sin(th))*R+n*((a.z-.5)*(.14+.5*smoothstep(0.,1.,uSwarm)));
  float gl=pow(.5+.5*sin(th*3.+uT*.7+sh),14.);
  o.c=mix(vec3(1.,.70,.38),vec3(1.,.93,.84),b.y)*(.020+.34*gl*b.z);o.s=.011+.012*b.z;return o;}

P sInfall(vec4 a,vec4 b){P o;float f=fract(a.x+uT*.02);float r=mix(3.2,17.,pow(a.x,1.4))*(1.-uFall);
  float th=a.y*TAU+uT*3.2*pow(r+.4,-1.5)+uFall*9./(r+.3);
  float g=(a.z+b.y-1.)*.10*r;o.p=vec3(cos(th)*r,g*.5,sin(th)*r);
  o.c=blackbody(1300.+7000.*exp(-(r-2.)*.33))*(.012+.05*exp(-r*.16))*(.3+b.z)*smoothstep(3.,6.,r)*step(b.w,.4);o.s=.012+.014*b.x;return o;}

P state(int i,vec4 a,vec4 b,vec2 uv){
  if(i==0)return sOne(a,b);if(i==1)return sBang(a,b);if(i==2)return sText(a,b,uv);if(i==3)return sWeb(a,b);
  if(i==4)return sGalaxy(a,b);if(i==5)return sNebula(a,b);if(i==6)return sDisc(a,b);if(i==7)return sRing(a,b);
  if(i==8)return sSpore(a,b);if(i==9)return sCity(a,b);if(i==10)return sSwarm(a,b);return sInfall(a,b);}
void main(){ivec2 ip=ivec2(gl_FragCoord.xy);uint id=uint(ip.y)*uint(uN)+uint(ip.x);
  vec4 a=rnd(id,1u),b=rnd(id,2u);if(uHalf>.5)b.w*=.5;
  P s=state(uA,a,b,vUv);
  if(uMix>0.&&uA!=uB){P e=state(uB,a,b,vUv);float k=.55;float ra=fract(b.y*7.3+a.x*3.1);float m=sat(uMix*(1.+k)-ra*k);m=m*m*m*(m*(m*6.-15.)+10.);
    float mid=sin(m*PI);vec3 p=mix(s.p,e.p,m);float L=distance(s.p,e.p);
    if(mid>.004)p+=curl(p*.018+.5)*mid*min(L,16.)*.30;s.p=p;s.s=mix(s.s,e.s,m);s.c=mix(s.c,e.c,m);}
  s.p+=texelFetch(uOff,ip,0).xyz;
  oPos=vec4(s.p,s.s);oCol=vec4(s.c*uDim,1.);}`;

// Stateful layer: the visitor's hand. Offsets carry real momentum and spring back.
const offs = /* glsl */`
precision highp float; in vec2 vUv; layout(location=0) out vec4 oOff; layout(location=1) out vec4 oVel;
uniform sampler2D uOff,uVel,uPos; uniform vec3 uRo,uRd; uniform float uForce,uRad,uDt,uSpin;
void main(){ivec2 i=ivec2(gl_FragCoord.xy);vec3 o=texelFetch(uOff,i,0).xyz,v=texelFetch(uVel,i,0).xyz,p=texelFetch(uPos,i,0).xyz;
  vec3 q=uRo+uRd*max(dot(p-uRo,uRd),0.);vec3 d=q-p;float r=length(d)+1e-4;float w=exp(-r*r/(uRad*uRad));
  vec3 n=d/r;v+=(n*uForce+cross(uRd,n)*uSpin)*w*uDt*uRad;
  v+=-o*5.5*uDt;v*=exp(-2.1*uDt);o+=v*uDt;float l=length(o);if(l>uRad*3.)o*=uRad*3./l;
  oOff=vec4(o,1.);oVel=vec4(v,1.);}`;

const vert = /* glsl */`
precision highp float; uniform sampler2D tPos,tCol; uniform float uN,uH,uFocus,uAper,uMaxS,uGain,uNear; out vec3 vC; out float vSoft;
void main(){ivec2 i=ivec2(gl_VertexID%int(uN),gl_VertexID/int(uN));vec4 p=texelFetch(tPos,i,0);vec3 c=texelFetch(tCol,i,0).rgb;
  vec4 mv=viewMatrix*vec4(p.xyz,1.);float z=-mv.z;gl_Position=projectionMatrix*mv;
  float f=projectionMatrix[1][1]*uH*.5;float s=2.*p.w*f/max(z,1e-3);
  float coc=uAper*abs(z-uFocus)/max(z,.02)*uH*.5;
  float d=clamp(sqrt(s*s+coc*coc),1.35,uMaxS);
  vC=c*uGain*min(s*s/(d*d),4.)*smoothstep(uNear*.4,uNear*2.,z);vSoft=sat_(coc/(s+1.));
  if(z<uNear*.4||dot(vC,vec3(1.))<2e-4)gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=d+1.;}`.replace('void main', 'float sat_(float x){return clamp(x,0.,1.);}\nvoid main');
const frag = /* glsl */`
precision highp float; in vec3 vC; in float vSoft; out vec4 o; uniform sampler2D tDepth; uniform float uDepthOn; uniform vec2 uRes;
void main(){if(uDepthOn>.5&&gl_FragCoord.z>texture(tDepth,gl_FragCoord.xy/uRes).x)discard;vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;
  float g=exp(-r*3.6)*1.5*(1.-r*r);float bk=smoothstep(1.,.80,r)*(.75+.5*r);o=vec4(vC*mix(g,bk,vSoft),0.);}`;

function textTexture() {
  // GENESIS drawn as pure strokes, then sampled into particle positions
  const W = 1400, H = 260, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.strokeStyle = '#fff'; g.lineWidth = 7; g.lineCap = 'butt';
  const top = 40, h = 180, w = 118, gap = 76; let x = (W - (7 * w + 6 * gap)) / 2 + gap * .0;
  const P = (f) => { g.beginPath(); f(); g.stroke(); };
  const m = top + h / 2, b = top + h;
  const G = x0 => P(() => { g.moveTo(x0 + w, top); g.lineTo(x0 + h / 2 * .8, top); g.bezierCurveTo(x0 - 18, top, x0 - 18, b, x0 + h / 2 * .8, b); g.lineTo(x0 + w, b); g.lineTo(x0 + w, m); g.lineTo(x0 + w * .56, m); });
  const E = x0 => { for (const y of [top, m, b]) P(() => { g.moveTo(x0, y); g.lineTo(x0 + w, y); }); };   // three bare strokes
  const N = x0 => P(() => { g.moveTo(x0, b); g.lineTo(x0, top + 3); g.lineTo(x0 + w, b - 3); g.lineTo(x0 + w, top); });
  const S = x0 => P(() => { g.moveTo(x0 + w, top); g.lineTo(x0 + 36, top); g.bezierCurveTo(x0 - 12, top, x0 - 12, m, x0 + 36, m); g.lineTo(x0 + w - 36, m); g.bezierCurveTo(x0 + w + 12, m, x0 + w + 12, b, x0 + w - 36, b); g.lineTo(x0, b); });
  const I = x0 => P(() => { g.moveTo(x0 + w / 2, top - 3); g.lineTo(x0 + w / 2, b + 3); });
  [G, E, N, E, S, I, S].forEach(f => { f(x); x += w + gap; });
  const d = g.getImageData(0, 0, W, H).data, pts = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (d[(j * W + i) * 4 + 3] > 110) pts.push(i, j);
  const n = 512, a = new Float32Array(n * n * 4), cnt = pts.length / 2;
  for (let k = 0; k < n * n; k++) { const q = (Math.random() * cnt) | 0; a[k * 4] = (pts[q * 2] + Math.random() - W / 2) / W * 2; a[k * 4 + 1] = -(pts[q * 2 + 1] + Math.random() - (top + h / 2)) / W * 2; }
  const t = new THREE.DataTexture(a, n, n, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t;
}

export class Particles {
  constructor(N, noise3, curl3) {
    this.N = N;
    const F = { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, count: 2 };
    this.tgt = rt(N, N, F); this.o = [rt(N, N, { ...F, type: THREE.HalfFloatType }), rt(N, N, { ...F, type: THREE.HalfFloatType })];
    const g = grf(66), V = v => ({ value: v });
    this.simP = new Pass(sim, {
      uN: V(N), uT: V(0), uA: V(0), uB: V(0), uMix: V(0), uBang: V(0), uWeb: V(0), uFall: V(0), uSwarm: V(0), uTraffic: V(0), uCount: V(0), uFireAmt: V(0), uSpore: V(0), uLaunch: V(0), uMolten: V(0), uDim: V(1),
      uText: V(textTexture()), uOff: V(null), tN3: V(noise3), tC3: V(curl3), uHalf: V(0), uGC: V(GC), uPP: V(PP), uRN: V(RINGN), uCityP: V(CITY), uFireP: V(FIRE), uCam: V(new THREE.Vector3()), uFwd: V(new THREE.Vector3()), uPR: V(PR), uTextA: V(13), tW0: V(null), tW1: V(null),
    });
    this.webP = new Pass(webBake, { uN: V(N), uK: V(g.k), uAk: V(g.a) });
    this.offP = new Pass(offs, { uOff: V(null), uVel: V(null), uPos: V(null), uRo: V(new THREE.Vector3()), uRd: V(new THREE.Vector3(0, 0, -1)), uForce: V(0), uSpin: V(0), uRad: V(1), uDt: V(.016) });
    const geo = new THREE.BufferGeometry(); geo.setDrawRange(0, N * N);
    this.mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { tPos: V(this.tgt.textures[0]), tCol: V(this.tgt.textures[1]), uN: V(N), uH: V(900), uFocus: V(5), uAper: V(0), uMaxS: V(48), uGain: V(1), uNear: V(.05), tDepth: V(null), uDepthOn: V(0), uRes: V(new THREE.Vector2(1, 1)) } });
    this.points = new THREE.Points(geo, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 50;
    this.i = 0; this.gainN = Math.pow(524288 / (N * N), .8);
  }
  /** On the ground only half the population is ever visible, so only half is simulated and drawn. */
  step(renderer, dt, half, frac = 1) {
    if (!this.web) { this.web = rt(this.N, this.N, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, count: 2 }); this.webP.render(renderer, this.web); this.simP.u.tW0.value = this.web.textures[0]; this.simP.u.tW1.value = this.web.textures[1]; }
    const rows = half ? this.N >> 1 : Math.round(this.N * frac), cut = rows < this.N; this.simP.u.uHalf.value = half ? 1 : 0; this.points.geometry.setDrawRange(0, rows * this.N);
    for (const t of [this.tgt, ...this.o]) { t.scissorTest = cut; t.scissor.set(0, 0, this.N, rows); }
    // the hand's influence decays within seconds; skip the pass once everything is home again
    const f = Math.abs(this.offP.u.uForce.value) + Math.abs(this.offP.u.uSpin.value); this.rest = f > .02 ? 0 : (this.rest ?? 9) + dt; if (this.rest > 5) { this.simP.u.uOff.value = this.o[this.i].textures[0]; this.simP.render(renderer, this.tgt); return; }
    const a = this.o[this.i], b = this.o[1 - this.i], u = this.offP.u;
    u.uOff.value = a.textures[0]; u.uVel.value = a.textures[1]; u.uPos.value = this.tgt.textures[0]; u.uDt.value = Math.min(dt, .033);
    this.offP.render(renderer, b); this.i = 1 - this.i;
    this.simP.u.uOff.value = b.textures[0]; this.simP.render(renderer, this.tgt);
  }
  dispose() { this.tgt.dispose(); this.o.forEach(x => x.dispose()); this.points.geometry.dispose(); }
}
