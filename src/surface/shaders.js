import { common, stars } from '../glsl/common.js';
import { atmo, WORLD } from '../core/bake.js';
import { GRID, PARK } from './geometry.js';

const f4 = x => x.toFixed(4);
/** Street grid: xy = distance past the kerb in each direction (negative is road), zw = position along the block. */
const streets = `vec4 street(vec2 p){float c=${f4(Math.cos(GRID.a))},s=${f4(Math.sin(GRID.a))};vec2 q=vec2(c*p.x+s*p.y,-s*p.x+c*p.y),P=vec2(${f4(GRID.u)},${f4(GRID.v)});vec2 e=abs(fract(q/P)-.5)*P;return vec4(e.x-${f4(GRID.su)},e.y-${f4(GRID.sv)},q);}`;

export const skyFns = /* glsl */`
uniform sampler2D tSky,tAmb; uniform float uSunI;
vec3 skyLut(vec3 d){float az=atan(d.x,d.z)/TAU+.5;float e=asin(clamp(d.y,-1.,1.))/(PI*.5);return texture(tSky,vec2(az,.5+.5*sign(e)*sqrt(abs(e)))).rgb*uSunI;}
vec3 ambient(vec3 n){vec3 u=texelFetch(tAmb,ivec2(0,0),0).rgb,h=texelFetch(tAmb,ivec2(1,0),0).rgb,g=texelFetch(tAmb,ivec2(2,0),0).rgb;
  return n.y>0.?mix(h,u,n.y):mix(h,g,-n.y);}
`;
// Lighting shared by every solid thing on the planet.
export const lightFns = common + skyFns + /* glsl */`
uniform sampler2D tH,tN,tShadow,tTile; uniform vec3 uKeyDir,uKeyCol,uCam,uFireP,uCityP,uFogCol; uniform float uT,uFire,uGlow,uRefl,uFogD;
const float WS=${WORLD}.;
vec2 wuv(vec2 p){return p/WS+.5;}
float hgt(vec2 p){return texture(tH,wuv(p)).x;}
float sunVis(vec3 p){vec2 s=texture(tShadow,wuv(p.xz)).xy;return smoothstep(s.x-s.y,s.x+s.y,p.y+.25);}
vec3 fireLight(vec3 p,vec3 n){vec3 d=uFireP+vec3(sin(uT*7.)*.012,.13+sin(uT*11.3)*.012,cos(uT*8.7)*.012)-p;float r2=dot(d,d);float f=.82+.18*sin(uT*9.)*sin(uT*5.3+1.);
  return vec3(1.,.50,.20)*uFire*f*(.06+.94*max(dot(n,d/sqrt(r2)),0.))/(r2*5.+.07)*exp(-r2*.05);}
vec3 cityLight(vec3 p,vec3 n){vec3 d=uCityP+vec3(0.,26.,0.)-p;float r2=dot(d,d);return vec3(1.,.66,.36)*uGlow*(.4+.6*max(dot(n,d/sqrt(r2)),0.))*260./(r2+900.);}
vec3 shade(vec3 a,vec3 n,vec3 p,float ao,float vis){return a*(uKeyCol*max(dot(n,uKeyDir),0.)*vis+ambient(n)*ao+fireLight(p,n)+cityLight(p,n)*ao);}
vec3 reflFog(vec3 c,vec3 p){if(uRefl<.5)return c;float d=length(p-uCam);float f=1.-exp(-d*uFogD);return mix(c,uFogCol,f);}
`;
const F = `precision highp float; precision highp sampler3D;\n`;

export const skyLutFS = F + common + atmo + /* glsl */`
in vec2 vUv; out vec4 o; uniform sampler2D tTr; uniform vec3 uSun; uniform float uAlt;
vec3 Tr(float r,float mu){return texture(tTr,tUv(r,mu)).rgb;}
void main(){float s=vUv.y*2.-1.;float e=sign(s)*s*s*PI*.5;float az=(vUv.x-.5)*TAU;vec3 d=vec3(sin(az)*cos(e),sin(e),cos(az)*cos(e));
  float r0=RG+max(uAlt,.02);vec3 p0=vec3(0.,r0,0.);vec2 g=iSphere(p0,d,RG),t=iSphere(p0,d,RT);float L=(g.x>0.&&g.x<1e8)?g.x:t.y;
  float mu=dot(d,uSun);float pr=3./(16.*PI)*(1.+mu*mu),pm=min(hg(mu,.78),9.)*.85+.15*hg(mu,.2);
  vec3 od=vec3(0.),S=vec3(0.);const int N=36;float pt=0.;
  for(int i=0;i<N;i++){float x=(float(i)+1.)/float(N);float tt=L*x*x;float ds=tt-pt;float tm=(tt+pt)*.5;pt=tt;vec3 p=p0+d*tm;float r=length(p);vec3 dn=dens(r-RG);od+=ext(dn)*ds;
    float ms=dot(p/r,uSun);float hz=-sqrt(max(1.-RG*RG/(r*r),0.));float sv=smoothstep(hz-.012,hz+.012,ms);vec3 T=Tr(r,max(ms,hz+.001))*sv;
    vec3 m=Tr(r,max(ms,.02))*smoothstep(-.16,.12,ms)*.085;
    S+=exp(-od)*ds*(T*(bR*dn.x*pr+bM*dn.y*pm)+m*(bR*dn.x+bM*dn.y));}
  if(g.x>0.&&g.x<1e8){vec3 n=normalize(p0+d*g.x);S+=exp(-od)*vec3(.05,.055,.06)*Tr(RG+.02,max(dot(n,uSun),.0))*max(dot(n,uSun),0.)*.6;}
  o=vec4(S*18.,1.);}`;

export const ambFS = F + common + skyFns + /* glsl */`
in vec2 vUv; out vec4 o; uniform float uNight;
void main(){int k=int(gl_FragCoord.x);vec3 c=vec3(0.);
  if(k==3){for(int i=0;i<24;i++){float a=float(i)/24.*TAU;c+=skyLut(normalize(vec3(sin(a),.035,cos(a))));}o=vec4(c/24.,1.);return;}
  for(int i=0;i<48;i++){float a=float(i)*2.39996,z=(float(i)+.5)/48.;vec3 d=k==0?vec3(sin(a)*sqrt(1.-z*z),z,cos(a)*sqrt(1.-z*z)):vec3(sin(a),mix(.02,.5,z),cos(a));c+=skyLut(normalize(d));}
  c=c/48.*2.4;if(k==2)c*=.30;c+=vec3(.012,.017,.030)*uNight*(k==2?.3:1.);o=vec4(c,1.);}`;

// For every ground texel: the height below which sunlight is blocked. Usable by any point in the air, so fog gets true light shafts.
export const shadowFS = F + /* glsl */`
in vec2 vUv; out vec4 o; uniform sampler2D tH; uniform vec3 uKeyDir;
void main(){vec2 d=uKeyDir.xz;float l=length(d);float te=uKeyDir.y/max(l,1e-3);d/=max(l,1e-3);float m=-60.,ms=1.;float s=1.5;
  for(int i=0;i<56;i++){vec2 u=vUv+d*s/${WORLD}.;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)break;float h=texture(tH,u).x-s*te;if(h>m){m=h;ms=s;}s*=1.105;s+=.6;}
  o=vec4(m,.35+ms*.035,0.,1.);}`;

// Spectral ocean: direct inverse transform of a wind-driven spectrum on a tile, deep-water dispersion.
export const oceanFS = F + common + /* glsl */`
in vec2 vUv; out vec4 o; uniform vec4 uW[WN]; uniform float uT;
void main(){vec3 s=vec3(0.);float j=0.;for(int i=0;i<WN;i++){vec4 w=uW[i];float k=length(w.xy)*TAU/14.;float ph=dot(w.xy,vUv)*TAU+w.w-sqrt(.981*k)*uT;float c=cos(ph),n=sin(ph);
  s+=vec3(w.z*c,-w.z*n*w.xy*TAU/14.);j+=w.z*k*c;}o=vec4(s,j);}`;

const grid = /* glsl */`
uniform float uYaw,uSpread,uBack,uFar; uniform vec3 uGridC;
vec2 gridPos(vec3 position,out float dist){float r=position.y;dist=.04*pow(uFar/.04,r);if(r<=0.)dist=0.;float a=uYaw+position.x*uSpread;vec2 f=vec2(sin(uYaw),cos(uYaw));return uGridC.xz-f*uBack+vec2(sin(a),cos(a))*dist;}`;

export const terrainVS = F + `uniform sampler2D tH,tTile;` + grid + /* glsl */`
out vec3 vP; out float vD;
void main(){float d;vec2 q=gridPos(position,d);float h=texture(tH,q/${WORLD}.+.5).x;
  vec2 e=abs(q/${WORLD}.);float edge=smoothstep(.44,.5,max(e.x,e.y));h=mix(h,-30.,edge);
  h+=(texture(tTile,q*.09).x-.5)*.42*smoothstep(90.,20.,d)*smoothstep(-.6,.9,h);
  vP=vec3(q.x,h,q.y);vD=d;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
export const terrainFS = F + lightFns + /* glsl */`
${streets}
in vec3 vP; in float vD; out vec4 o; uniform float uGrow,uLumen,uHouse;
void main(){if(uRefl>.5&&vP.y<-.02)discard;vec4 nm=texture(tN,wuv(vP.xz));vec2 g=nm.xy;float ao=nm.z,er=nm.w;
  float dist=length(vP-uCam);vec4 t0=texture(tTile,vP.xz*.011),t1=mix(texture(tTile,vP.xz*.075+.3),texture(tTile,mat2(.8,-.6,.6,.8)*vP.xz*.0413+.1),.5)*1.35-.175,t2=texture(tTile,vP.xz*.61),t3=texture(tTile,vP.xz*3.7);
  float slope=length(g);vec3 n0=normalize(vec3(-g.x,1.,-g.y));
  // detail normals; steep faces read strata from the y axis
  float nr=smoothstep(140.,6.,dist);vec2 e=vec2(1./512.,0.)*2.;
  vec2 b1=vec2(texture(tTile,vP.xz*.075+e.xy).y-texture(tTile,vP.xz*.075-e.xy).y,texture(tTile,vP.xz*.075+e.yx).y-texture(tTile,vP.xz*.075-e.yx).y);
  vec2 b2=vec2(texture(tTile,vP.xz*.61+e.xy).x-texture(tTile,vP.xz*.61-e.xy).x,texture(tTile,vP.xz*.61+e.yx).x-texture(tTile,vP.xz*.61-e.yx).x);
  float strat=texture(tTile,vec2((vP.x+vP.z)*.012,vP.y*.060)).y;float strat2=texture(tTile,vec2((vP.x-vP.z)*.05,vP.y*.31)).x;
  float rk=smoothstep(.42,.85,slope+(t1.x-.5)*.35);
  vec3 n=normalize(n0+vec3(b1.x,0.,b1.y)*-(1.1+rk*2.6)+vec3(b2.x,0.,b2.y)*-1.5*nr);
  vec2 sd=abs(n0.x)>abs(n0.z)?vP.zy:vP.xy;vec4 s1=texture(tTile,sd*vec2(.055,.026)),s2=texture(tTile,sd*vec2(.19,.11)+.4);n=normalize(n+vec3(s1.x-.5,s2.y-.75,s1.y-.75)*rk*1.05);
  vec3 rock=mix(vec3(.050,.044,.052),vec3(.25,.195,.175),sat(strat*.75+strat2*.45-.25+(er-.5)*.5));rock*=(.50+.62*s1.y*s1.y+.42*s2.x)*(.80+.3*t1.y);
  vec3 soil=mix(vec3(.10,.066,.048),vec3(.19,.135,.098),t1.x);vec3 sand=mix(vec3(.36,.30,.24),vec3(.50,.43,.35),t2.x*.6+t3.x*.4);
  float patchy=t0.x*.65+t1.x*.35;float grow=smoothstep(0.,.35,uGrow*1.5-.12-vP.y*.0075-(1.-patchy)*.55-length(vP.xz-vec2(0.,20.))*.0006);
  vec3 veg=mix(vec3(.060,.010,.016),vec3(.24,.040,.036),t1.x*.6+t2.x*.45);veg=mix(veg,vec3(.42,.17,.065),smoothstep(.55,.75,t0.y)*.55);
  float vm=grow*smoothstep(.78,.42,slope+(t2.x-.5)*.3)*smoothstep(.35,1.1,vP.y+t2.x*.5)*smoothstep(88.,48.,vP.y+t1.x*18.);
  vec3 a=mix(soil,rock,rk);a=mix(a,veg,vm);float shore=smoothstep(1.25,.45,vP.y+(t1.x-.5)*.9);a=mix(a,sand,shore*(1.-rk*.7));
  float snow=smoothstep(50.,78.,vP.y+t0.x*34.-14.)*smoothstep(1.02,.55,slope+(t2.x-.5)*.25);a=mix(a,vec3(.78,.82,.88),snow);n=normalize(mix(n,n0,snow*.7));
  a*=1.-.42*smoothstep(.36,.02,vP.y)*smoothstep(-.5,.0,vP.y); // wet sand
  a*=mix(1.,.62+.6*t2.x,nr);
  float vis=sunVis(vP);vec3 v=normalize(uCam-vP);vec3 c=shade(a,n,vP,ao*(.72+.28*t1.y),vis);
  vec3 hv=normalize(uKeyDir+v);float ndh=max(dot(n,hv),0.);c+=uKeyCol*vis*(snow*.30+shore*.12*smoothstep(.3,.0,vP.y)+rk*.03)*pow(ndh,38.);
  c+=veg*uKeyCol*vis*vm*pow(sat(dot(-v,uKeyDir)),4.)*.8;
  // night bloom: mycelial veins under the meadow
  float vein=pow(1.-sat(abs(t1.x-.5)*9.),3.)*vm*smoothstep(110.,8.,dist);c+=vec3(1.,.44,.16)*vein*uLumen*.018*(.5+.5*sin(uT*.8-dist*.6));
  // the city's ground: asphalt, pavements, lane lines, and after dark the pools under the street lamps
  float cd=length((vP.xz-uCityP.xz)*vec2(.80,1.));if(uHouse>0.&&cd<66.&&vP.y>.5){float town=smoothstep(66.,58.,cd)*smoothstep(.9,1.6,vP.y)*smoothstep(0.,.55,uHouse);vec4 st=street(vP.xz-uCityP.xz);float px=max(dist*.0016,.012);
    vec2 pk=st.zw-vec2(${f4(PARK.u)},${f4(PARK.v)});vec2 pe=abs(pk)-vec2(${f4(PARK.hu)},${f4(PARK.hv)});float park=1.-smoothstep(-px,px,max(pe.x,pe.y));
    float road=(1.-smoothstep(-px,px,min(st.x,st.y)))*(1.-park);vec2 mid=abs(st.xy+vec2(${f4(GRID.su)},${f4(GRID.sv)}));float lane=max(smoothstep(.045+px,.02,mid.x)*step(.45,fract(st.w*.9))*step(0.,st.y),smoothstep(.045+px,.02,mid.y)*step(.45,fract(st.z*.9))*step(0.,st.x))*exp(-dist*.012)*(1.-park);
    vec3 g=mix(vec3(.21,.205,.195)*(.8+.4*t2.x),vec3(.045,.047,.052)*(.8+.4*t2.y),road);g=mix(g,vec3(.55),lane);
    vec2 pd=(pk-vec2(${f4(PARK.pond[0])},${f4(PARK.pond[1])}))/vec2(${f4(PARK.pond[2])},${f4(PARK.pond[3])});float pond=length(pd)+.07*sin(atan(pd.y,pd.x)*3.+1.);float path=min(abs(length(pk/vec2(5.9,8.6))-1.)*6.5,abs(pk.x+2.6-1.7*sin(pk.y*.42+.6)));
    float pth=(1.-smoothstep(.20,.20+px*2.,path))*smoothstep(1.06,1.12,pond);vec3 lawn=mix(vec3(.15,.024,.026),vec3(.30,.075,.040),t1.x*.6+t2.x*.5);g=mix(g,mix(mix(lawn,vec3(.40,.34,.27),max(pth,1.-smoothstep(1.03,1.03+px*2.,pond))),vec3(.012,.030,.034),1.-smoothstep(1.-px,1.+px,pond)),park);float wet=park*(1.-smoothstep(1.-px,1.+px,pond));vec3 L=shade(g,vec3(0.,1.,0.),vP,.55,vis*smoothstep(.02,.35,uKeyDir.y));
    vec2 lp=vec2(st.x<st.y?st.w:st.z,min(st.x,st.y));float lamp=exp(-pow(abs(fract(lp.x*.55)-.5)*1.8,2.)*3.2)*exp(-abs(lp.y+.12)*1.5);L+=vec3(1.,.68,.38)*(lamp*.26*(1.-park)+road*.035+park*(1.-wet)*(exp(-path*2.6)*.34+.035))*uHouse*uGlow*2.0;
    {vec3 wn=normalize(vec3((t3.x-.5)*.05,1.,(t2.y-.5)*.05)),wr=reflect(-v,wn);wr.y=abs(wr.y);L=mix(L,L+skyLut(wr)*(.05+.95*pow(1.-max(dot(v,wn),0.),4.))+(vec3(1.,.66,.34)*(.05+.55*smoothstep(.62,1.,pond))+vec3(.05,.09,.14))*uGlow*uHouse*(.35+1.3*t3.x*t2.y),wet);}
    c=mix(c,L,town);}
  o=vec4(reflFog(c,vP),1.);}`;

export const waterVS = F + `uniform sampler2D tOc;` + grid + /* glsl */`
uniform float uWave; out vec3 vP; out float vD;
void main(){float d;vec2 q=gridPos(position,d);float h=(texture(tOc,q/14.).x+.35*texture(tOc,q.yx/37.+.2).x*2.4)*uWave*smoothstep(110.,10.,d);
  vP=vec3(q.x,h,q.y);vD=d;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
export const waterFS = F + lightFns + /* glsl */`
in vec3 vP; in float vD; out vec4 o; uniform sampler2D tOc,tRefl; uniform mat4 uReflVP; uniform float uWave,uFrame,uLumen,uSail; uniform vec4 uBoat[10];
void main(){float dist=length(vP-uCam);vec3 v=(uCam-vP)/dist;
  vec2 q=vP.xz;mat2 r1=mat2(.8,-.6,.6,.8);
  vec4 a=texture(tOc,q/14.),b=texture(tOc,r1*q/5.3+.31),c=texture(tOc,r1*r1*q/1.7+uT*.004),d2=texture(tOc,q.yx/37.+.2);
  float fd=1./(1.+dist*.012);vec2 sl=(a.yz*.9+(b.yz*r1)*.55*fd+c.yz*.30*fd*fd+d2.zy*.7)*uWave;
  float gust=.55+.9*texture(tTile,q*.0045+uT*.0006).x;sl*=gust;
  vec3 n=normalize(vec3(-sl.x,1.,-sl.y));float nv=max(dot(n,v),.015);float F0=.02+.98*pow(1.-nv,5.);F0=min(F0,.92);
  // planar reflection, stretched vertically the way real chop smears lights
  vec4 cp=uReflVP*vec4(vP.x,0.,vP.z,1.);vec2 ru=cp.xy/cp.w*.5+.5;vec2 off=vec2(n.x,n.z)*vec2(.16,.0);vec2 vw=vec2(viewMatrix[0][0]*n.x+viewMatrix[2][0]*n.z,viewMatrix[0][2]*n.x+viewMatrix[2][2]*n.z);
  float j=ign(gl_FragCoord.xy,uFrame);vec3 rf=vec3(0.);float ws=0.;float str=(.010+.040*uWave)*smoothstep(4.,60.,dist)+.002;
  for(int i=0;i<5;i++){float f=(float(i)+j)/5.-.5;vec2 u=ru+vw*vec2(.42,-.75)*mix(.55,1.,smoothstep(0.,40.,dist))+vec2(f*.004,f*str);float w=1.-abs(f);rf+=min(texture(tRefl,clamp(u,.002,.998)).rgb,vec3(40.))*w;ws+=w;}rf/=ws;
  float depth=max(-hgt(q+n.xz*.6),0.)+vP.y;float path=depth*(1.+.6/max(v.y,.12));
  float vis=sunVis(vP+vec3(0.,.3,0.));vec3 amb=ambient(vec3(0.,1.,0.));
  vec3 bed=mix(vec3(.34,.29,.23),vec3(.20,.17,.13),texture(tTile,q*.3).x)*(uKeyCol*vis*max(uKeyDir.y,0.)*.7+amb*.7+fireLight(vP,n));
  vec3 ab=exp(-path*vec3(.95,.27,.30));vec3 sc=vec3(.004,.046,.054)*(uKeyCol*vis*(max(uKeyDir.y,0.)*.55+.10)+amb*.75);
  float sss=pow(sat(dot(-v,uKeyDir)*.5+.5),4.)*sat(a.x*2.2+.25)*vis;sc+=vec3(.03,.24,.20)*uKeyCol*sss*.16;
  vec3 body=bed*ab+sc*(1.-ab);
  vec3 h=normalize(uKeyDir+v);float al=mix(.045,.17,smoothstep(4.,260.,dist));float a2=al*al;float nh=max(dot(n,h),0.);float D=a2/(PI*pow(nh*nh*(a2-1.)+1.,2.));
  vec3 col=mix(body,rf,F0)+uKeyCol*vis*D*F0*.25*smoothstep(-.01,.05,uKeyDir.y);
  {vec3 lf=uFireP+vec3(0.,.12,0.)-vP;float ld=dot(lf,lf);vec3 hf=normalize(normalize(lf)+v);col+=vec3(1.,.42,.12)*uFire*pow(max(dot(n,hf),0.),140.)*1.1/(ld+.4);}
  // foam: shoreline swash and breaking crests
  float sw=sin(depth*5.5-uT*.85+texture(tTile,q*.05).x*6.)*.5+.5;float fm=smoothstep(.55,.0,depth)*(.25+.75*sw)*smoothstep(.38,.72,texture(tTile,q*.31+uT*.004).z*.42+texture(tTile,q*1.13-uT*.006).x*.55+sw*.22);
  float cr=smoothstep(.16,.42,a.w*uWave*gust+d2.w*.3*uWave)*texture(tTile,q*.8).x*fd;fm=sat(fm+cr*.75);
  if(uSail>.5)for(int i=0;i<10;i++){vec4 B=uBoat[i];float st=length(B.zw);if(st<.01)continue;vec2 dr=B.zw/st,e=q-B.xy;float l=-dot(e,dr);if(l<-.4*st||l>34.*st)continue;float s2=abs(dr.x*e.y-dr.y*e.x);if(s2>l*.42+st*2.)continue;l=max(l,0.);
    float churn=exp(-pow(s2/(st*(.34+l*.022)),2.))*exp(-l*.13/st);float arm=exp(-pow((s2-st*.25-l*.20)/(.07*st+l*.030),2.))*exp(-l*.10/st)*.75;float br=.35+1.1*texture(tTile,q*.55-dr*uT*.02).x;fm=sat(fm+(churn+arm)*br*min(1.,.45+st*.5));}
  col=mix(col,vec3(.80,.84,.86)*(uKeyCol*vis*max(uKeyDir.y,.04)*.8+amb*.8+fireLight(vP,vec3(0.,1.,0.))),fm*.8);
  col+=vec3(.16,.75,.66)*uLumen*(fm*.10+smoothstep(.25,.6,a.w*uWave)*.05*fd);
  o=vec4(col,1.);}`;

export const skyFS = F + common + stars + atmo + skyFns + /* glsl */`
in vec2 vUv; in vec3 vRay; out vec4 o; uniform vec3 uSun,uCam,uSunCol; uniform float uPx,uStarI,uRingI,uT,uRefl; uniform sampler3D tN3; uniform sampler2D tTr;
void main(){vec3 rd=normalize(vRay);vec3 d=rd;d.y=max(d.y,-.02);vec3 c=skyLut(d);vec3 T=texture(tTr,tUv(RG+.05,max(rd.y,.002))).rgb;
  float up=smoothstep(-.01,.05,rd.y);
  // rings seen from inside their own system: exact ray / ring-plane geometry
  vec3 N=normalize(vec3(.34,.52,.80));vec3 O=vec3(0.,1.,0.);float dn=dot(rd,N);float t=-dot(O,N)/dn;float rg=0.;vec3 rc=vec3(0.);
  if(t>0.&&rd.y>0.){vec3 h=O+rd*t;float r=length(h);if(r>1.40&&r<2.47){float n=.35+.65*smoothstep(.35,.6,texture(tN3,vec3(r*2.5*.42,.13,.77)).g);n*=.45+.55*texture(tN3,vec3(r*2.9,.4,.2)).g*1.8;
      n*=1.-.96*smoothstep(.012,.0,abs(r-2.02)-.008);n*=.75+.35*texture(tN3,vec3(r*11.,.7,.1)).a;rg=n*smoothstep(1.42,1.50,r)*smoothstep(2.45,2.38,r)*up;
      float b=dot(h,uSun);float sh=b<0.?smoothstep(.985,1.015,length(h-uSun*b)):1.;rc=mix(vec3(.95,.78,.66),vec3(.62,.76,.98),sat(texture(tN3,vec3(r*1.7,.2,.6)).g*2.2-.55))*(sh*.94+.018);}}
  vec3 st=vec3(0.);vec3 bn=normalize(vec3(.62,.34,-.70));float b=dot(rd,bn);float f=texture(tN3,rd*.55+.1).g,f2=texture(tN3,rd*1.7).r,f3=texture(tN3,rd*4.6).g;
  float mw=exp(-b*b*17.);float du=smoothstep(.40,.64,f*.5+f2*.42+f3*.12)*exp(-b*b*95.);
  st+=mix(vec3(.38,.46,.72),vec3(1.,.72,.50),smoothstep(.1,.95,dot(rd,normalize(vec3(-.5,.30,-.8)))))*mw*(.18+f*1.3)*(1.-du*.92)*.085;
  c+=(st*(1.-rg*.85)*uStarI+rc*rg*uRingI)*T*up;
  // two moons
  for(int i=0;i<2;i++){vec3 m=i==0?normalize(vec3(-.52,.34,-.78)):normalize(vec3(-.30,.50,-.81));float R=i==0?.040:.012;float a=length(cross(rd,m));if(dot(rd,m)>0.&&a<R){float z=sqrt(1.-a*a/(R*R));
    vec3 x=normalize(cross(vec3(0,1,0),m)),y=cross(m,x);vec3 nn=normalize(x*dot(rd,x)/R+y*dot(rd,y)/R-m*z);float l=max(dot(nn,normalize(vec3(.86,.30,.42))),0.);
    float cr=texture(tN3,nn*.75+float(i)).b*.6+texture(tN3,nn*.3+.2).g*.6;c=mix(c,skyLut(d)+vec3(.82,.76,.70)*l*cr*uRingI*1.4*T,smoothstep(R,R*.965,a)*up);}}
  float sd=length(cross(rd,uSun));if(dot(rd,uSun)>0.){float disc=smoothstep(.0125,.0112,sd);c+=uSunCol*(disc*26.*(.45+.55*sqrt(max(1.-sd*sd/.000157,0.)))+exp(-sd*42.)*.35)*up;}
  o=vec4(c,1.);}`;

// Volumetrics: height fog with real light shafts, and a raymarched cloud deck.
export const volFS = F + lightFns + /* glsl */`
in vec2 vUv; in vec3 vRay; out vec4 o; uniform sampler2D tDepth; uniform sampler3D tN3; uniform mat4 uInvVP; uniform float uFrame,uFogH,uCloud,uCovr,uNear,uHaze; uniform vec3 uSun;
const float C0=88.,C1=150.;
float cl(vec3 p,bool hi){float h=(p.y-C0)/(C1-C0);if(h<0.||h>1.)return 0.;vec3 q=p+vec3(uT*.9,0.,uT*.3);float c=textureLod(tTile,q.xz*.00105,2.).x;
  float g=smoothstep(0.,.10,h)*smoothstep(1.,.30,h);float th=1.-sat(uCovr*.62+(c-.5)*2.6+.10);if(g<th)return 0.;float n=texture(tN3,q*vec3(.0062,.0085,.0062)).r;float d=n*g-th;if(d<0.)return 0.;
  if(hi){d-=(1.-texture(tN3,q*.029).b)*.20*(1.-d);d-=(1.-texture(tN3,q*.09).b)*.06;}return sat(d*2.6);}
void main(){float dz=texture(tDepth,vUv).x;vec3 rd=normalize(vRay);float L=2600.;if(dz<1.){vec4 w=uInvVP*vec4(vUv*2.-1.,dz*2.-1.,1.);L=length(w.xyz/w.w-uCam);}
  float j=ign(gl_FragCoord.xy,uFrame);float mu=dot(rd,uKeyDir);vec3 up=ambient(vec3(0.,1.,0.)),hz=texelFetch(tAmb,ivec2(3,0),0).rgb;vec3 hd=skyLut(normalize(vec3(rd.x,.03+max(rd.y,0.)*.5,rd.z)));
  vec3 C=vec3(0.);float T=1.;
  // clouds
  vec3 cc=vec3(0.);float ct=1.,cd=L;
  if(uCloud>.001){float a=(C0-uCam.y)/rd.y,b=(C1-uCam.y)/rd.y;float t0=max(min(a,b),0.),t1=min(max(a,b),min(L,1500.));
    if(uCam.y>C0&&uCam.y<C1)t0=0.;if(t1>t0){const int N=CSTEPS;float len=min(t1-t0,620.);float ds=len/float(N);float t=t0+ds*j;float wd=0.,wt=0.;
      float ph=mix(hg(mu,.72),hg(mu,-.18),.35)+.05;
      for(int i=0;i<N;i++){vec3 p=uCam+rd*t;float d=cl(p,true)*uCloud;if(d>.002){float s=0.;for(int k=1;k<=3;k++)s+=cl(p+uKeyDir*float(k*k)*4.2,false)*float(2*k-1)*4.2;
          float bt=exp(-s*.115)+.28*exp(-s*.030);float pw=1.-.65*exp(-d*7.);vec3 S=uKeyCol*bt*pw*ph*7.8*sunVis(p)+up*(.30+.70*sat((p.y-C0)/(C1-C0)))*1.05+cityLight(p,vec3(0.,-1.,0.))*.35;
          float al=1.-exp(-d*ds*.135);cc+=ct*al*S;wd+=t*al*ct;wt+=al*ct;ct*=1.-al;if(ct<.01)break;}t+=ds;}
      if(wt>0.){cd=wd/wt;float f=exp(-cd*.00085);cc=mix(hd*(1.-ct),cc,f);}}}
  // fog
  float end=min(mix(cd,L,ct),2200.);const int M=FSTEPS;float pt=0.;float pf=mix(hg(mu,.74),hg(mu,.12),.55);vec3 fi=vec3(0.);float ft=1.;
  for(int i=0;i<M;i++){float x=(float(i)+j)/float(M);float x1=(float(i)+1.)/float(M);float tt=end*x1*x1*sqrt(x1);float ds=tt-pt;float tm=mix(pt,tt,j);pt=tt;vec3 p=uCam+rd*tm;
    float y=max(p.y,0.);float n=texture(tN3,vec3(p.x*.006+uT*.0022,p.y*.014,p.z*.006)).g;
    float d=uFogD*exp(-y/uFogH)*(.30+smoothstep(.36,.68,n)*1.9)+uHaze*exp(-y/75.);
    vec3 S=uKeyCol*sunVis(p)*pf*2.6+mix(hd,up,.35)*.62;
    {vec3 q=uCityP+vec3(0.,24.,0.)-p;q.y*=.8;S+=vec3(1.,.55,.26)*uGlow*70./(dot(q,q)+420.);}
    {vec3 q=uFireP+vec3(0.,.15,0.)-p;S+=vec3(1.,.40,.12)*uFire*.55/(dot(q,q)*9.+.25);}
    float al=1.-exp(-d*ds);fi+=ft*al*S;ft*=1.-al;}
  C=fi+ft*cc;T=ft*ct;o=vec4(C,T);}`;

// ---------- living things ----------
export const windFn = `vec2 wind(vec2 p,float t){float a=texture(tTile,p*.013-vec2(t*.021,t*.008)).x,b=texture(tTile,p*.09-vec2(t*.10,t*.05)).x;return vec2(.9,.35)*(a*a*2.1+b*.35-.35);}`;

export const grassVS = F + `uniform sampler2D tH,tN,tTile;uniform float uT,uGrow;uniform vec3 uGridC,uFwd,uFireP;` + common + windFn + /* glsl */`
in vec4 aR; out vec3 vP,vN; out float vY,vK,vG;
void main(){float B=uBox;vec2 c=uGridC.xz+uFwd.xz*B*.44;vec2 q=mod(aR.xy*B-c,B)-B*.5+c;vec2 id=floor((q-aR.xy*B)/B+.5);float rnd=fract(aR.z+h12(id)*7.);
  vec2 uv=q/${WORLD}.+.5;float h=texture(tH,uv).x;h+=(texture(tTile,q*.09).x-.5)*.42*smoothstep(-.6,.9,h);vec4 nm=texture(tN,uv);
  float cl=texture(tTile,q*.055).x,c2=texture(tTile,q*.21+.4).x;float m=smoothstep(.40,.62,cl*.6+c2*.5)*smoothstep(.62,1.25,h)*smoothstep(.75,.45,length(nm.xy))*smoothstep(B*.5,B*.40,length(q-c));
  m*=smoothstep(.10,.24,length(q-uFireP.xz)+rnd*.06);
  float g=smoothstep(rnd*.55,rnd*.55+.45,uGrow*1.05)*m;vK=step(.962,aR.w);
  float H=mix(.035,.115,rnd*rnd)*g*(.7+cl*.7)*(1.+vK*.75);float y=position.y;float an=aR.w*47.;vec2 f=vec2(cos(an),sin(an));
  vec2 w=wind(q,uT)*(.55+.5*rnd);vec2 bend=f*.34*(.4+rnd)+w*1.25;
  float wd=.0042*(1.-y*y*.85)*(.7+rnd*.6)*sqrt(g);if(vK>.5)wd=mix(.0016,.0085*smoothstep(0.,.3,g),smoothstep(.78,.86,y)*smoothstep(1.02,.93,y));
  vec3 p=vec3(q.x,h,q.y)+vec3(-f.y,0.,f.x)*position.x*wd+vec3(bend.x*y*y,y*(1.-.22*dot(bend,bend)*y),bend.y*y*y)*H;
  if(g<.02)p=vec3(0.,-99.,0.);
  vN=normalize(vec3(f.x*.7+position.x*f.y*-.6,.9,f.y*.7+position.x*f.x*.6));vP=p;vY=y;vG=rnd;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
export const grassFS = F + lightFns + /* glsl */`
in vec3 vP,vN; in float vY,vK,vG; out vec4 o; uniform float uLumen;
void main(){vec3 a=mix(vec3(.050,.006,.012),mix(vec3(.38,.055,.050),vec3(.52,.23,.085),vG*vG),vY*vY*.85+.10);float vis=sunVis(vP);vec3 v=normalize(uCam-vP);
  vec3 c=shade(a,normalize(vN),vP,.25+.75*vY,vis);c+=a*uKeyCol*vis*pow(sat(dot(-v,uKeyDir)),5.)*3.2*vY;
  float tip=vK*smoothstep(.76,.84,vY);c+=mix(vec3(1.,.55,.20),vec3(.45,.95,.80),step(.7,vG))*tip*uLumen*(.5+.5*sin(uT*1.1+vG*40.))*1.1;c+=a*tip*.3;o=vec4(c,1.);}`;

export const treeVS = F + `uniform sampler2D tTile;uniform float uT,uGrow;` + common + windFn + /* glsl */`
in vec4 aI,aJ; in vec3 aK; out vec3 vP,vN; out vec3 vK; out float vS; out vec2 vT;
void main(){float g=smoothstep(aJ.x*.65,aJ.x*.65+.35,uGrow);float s=aI.w*g;vec3 p=position;float c=cos(aJ.y),n=sin(aJ.y);
  float unf=smoothstep(.55,1.,g);if(aK.x>.5){vec3 pv=vec3(aK.y,0.,aK.z);p.xz=mix(pv.xz,p.xz,.15+.85*unf);}
  p.xz=mat2(c,n,-n,c)*p.xz;vec3 N=normal;N.xz=mat2(c,n,-n,c)*N.xz;
  vec2 w=wind(aI.xz,uT);p.xz+=w*p.y*p.y*.075;p.y+=sin(uT*.9+aJ.z*9.+p.x*3.)*.006*aK.x;
  vP=aI.xyz+p*s;if(g<.01)vP=vec3(0.,-99.,0.);vN=N;vT=uv;vK=vec3(aK.x,position.y,aJ.z);vS=aI.w;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
export const treeFS = F + lightFns + /* glsl */`
in vec3 vP,vN,vK; in float vS; in vec2 vT; out vec4 o; uniform float uLumen;
void main(){if(uRefl>.5&&vP.y<0.)discard;vec3 v=normalize(uCam-vP);vec3 n=normalize(vN);if(!gl_FrontFacing)n=-n;float cap=vK.x;
  vec3 top=mix(vec3(.30,.028,.040),vec3(.60,.16,.085),vK.z);top=mix(top,vec3(.62,.34,.13),step(.86,fract(vK.z*7.3)));vec3 a=mix(vec3(.17,.125,.115),top,cap);
  float gill=.5+.5*cos(vT.x*TAU*46.);float vein=pow(.5+.5*cos(vT.x*TAU*11.+sin(vT.y*9.)*.35),18.);float fw=fwidth(vT.x*46.);gill=mix(gill,.5,sat(fw*1.6));float spot=texture(tTile,vT*vec2(3.,.55)+vK.z).x;a*=mix(1.,.55+.75*spot,cap);a=mix(a,a*vec3(1.5,1.25,.9),cap*smoothstep(.80,1.,vT.y)*.8);
  float vis=sunVis(vP);float und=cap*smoothstep(.1,-.25,n.y);vec3 c=shade(a*(1.-und*.45),n,vP,mix(.55+.45*vK.y,.85-und*.35,cap),vis);
  c+=a*uKeyCol*vis*cap*(pow(sat(dot(-v,uKeyDir)),3.)*1.1+.16)*(1.-.5*vein)*(1.-.4*und*gill);
  c+=a*vec3(1.,.70,.42)*uGlow*step(length(vP.xz-uCityP.xz),45.)*(.55+1.0*sat(-n.y+.2))*.85;
  float pulse=.55+.45*sin(uT*.55+vK.z*30.);c+=mix(vec3(1.,.42,.14),vec3(1.,.70,.36),vK.z)*und*uLumen*(.05+.16*gill*vT.y+.42*vein*(1.-vT.y*.5)+.5*smoothstep(.93,1.,vT.y))*.42*pulse;c+=vec3(1.,.42,.14)*(1.-cap)*uLumen*.012*pulse;
  o=vec4(reflFog(c,vP),1.);}`;

export const beingVS = F + common + /* glsl */`
in vec4 aI,aJ; uniform float uT,uLook,uCrowd; out vec3 vP,vN,vF; out float vY,vE;
void main(){vec3 p=position;float y=p.y;float k=smoothstep(.74,.84,y);
  // heads tilt back to look at the sky
  float a=-uLook*.62*(.75+.5*aJ.z);vec2 pv=vec2(.79,-.010);vec2 q=vec2(p.y-pv.x,p.z-pv.y);q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;p.y=mix(p.y,q.x+pv.x,k);p.z=mix(p.z,q.y+pv.y,k);
  float sw=sin(uT*.7+aJ.z*20.)*.012+sin(uT*.31+aJ.z*7.)*.016;p.x+=sw*y*y;p.z+=cos(uT*.5+aJ.z*11.)*.010*y*y;
  vec3 N=normal;vF=normal;float c=cos(aJ.y),n=sin(aJ.y);p.xz=mat2(c,-n,n,c)*p.xz;N.xz=mat2(c,-n,n,c)*N.xz;float s=aI.w*step(aJ.x,uCrowd);
  vP=aI.xyz+p*s;vN=N;vY=y;vE=step(1.5,uv.x);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
export const beingFS = F + lightFns + /* glsl */`
in vec3 vP,vN,vF; in float vY,vE; out vec4 o; uniform float uLumen;
void main(){vec3 n=normalize(vN),v=normalize(uCam-vP);vec3 a=mix(vec3(.060,.040,.040),vec3(.17,.135,.125),smoothstep(.74,.78,vY));a=mix(a,vec3(.20,.085,.045),smoothstep(.06,.02,abs(vY-.045))*.7+smoothstep(.02,.008,abs(vY-.60))*.5);
  vec3 c=shade(a,n,vP,.35+.6*vY,sunVis(vP));float rim=pow(1.-abs(dot(n,v)),3.);c+=ambient(vec3(0,1,0))*rim*.5+fireLight(vP,n)*rim*.18;
  c+=vec3(1.,.50,.18)*exp(-pow((vY-.655)*34.,2.))*pow(max(vF.z,0.),6.)*uLumen*.5;c+=vec3(1.,.80,.50)*vE*.9;o=vec4(c,1.);}`;

export const fireVS = F + `uniform vec3 uFireP,uCam;uniform float uS;out vec2 vU;void main(){vec3 f=normalize(vec3(uCam.x-uFireP.x,0.,uCam.z-uFireP.z));vec3 r=vec3(f.z,0.,-f.x);vU=position.xy;vec3 p=uFireP+(r*position.x*.17+vec3(0.,1.,0.)*(position.y*.19+.165))*uS;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
export const fireFS = F + /* glsl */`in vec2 vU;out vec4 o;uniform sampler3D tN3;uniform float uT,uFire;float sat(float x){return clamp(x,0.,1.);}
void main(){vec2 p=vU;float y=p.y*.5+.5;float n=texture(tN3,vec3(p.x*.22,y*.26-uT*.42,uT*.055)).g-.5,n2=texture(tN3,vec3(p.x*.6,y*.55-uT*.95,.4+uT*.08)).g-.5;p.x+=(n*1.7+n2*.95)*(.10+y*1.25);float tg=texture(tN3,vec3(vU.x*.42+.2,uT*.10,.6)).g;y/=.42+1.05*tg;
  float w=mix(.62,.02,pow(sat(y),.62));float d=1.-abs(p.x)/w;float f=smoothstep(0.,.75,d+n2*.8)*smoothstep(1.,.35,y+n*.7)*smoothstep(0.,.08,y);
  vec3 c=mix(vec3(1.,.16,.02),vec3(1.,.55,.16),smoothstep(.15,.7,f));c=mix(c,vec3(1.,.88,.58),smoothstep(.62,1.,f*(1.25-y*.75)));float e=length(vU*vec2(1.,.8)+vec2(0.,.35));o=vec4(c*f*f*7.5*uFire+vec3(1.,.36,.10)*uFire*exp(-e*e*5.)*.22*smoothstep(1.,.6,e),0.);}`;

// ---------- the city ----------
export const towerVS = F + common + /* glsl */`
in vec4 aI,aJ; uniform float uCity; out vec3 vP,vN,vL; out vec4 vJ; out float vTop;
void main(){float g=smoothstep(aJ.x,aJ.x+.22,uCity);g=g*g*(3.-2.*g);float H=aJ.z;vec3 p=position;float y=p.y*g;float A=aJ.y+p.y*aJ.w;float c=cos(A),n=sin(A);mat2 m=mat2(c,n,-n,c);
  p.xz=m*p.xz;vec3 N=normal;N.xz=m*N.xz;N.y*=aI.w/H;vP=aI.xyz+vec3(p.x*aI.w,y*H-.3,p.z*aI.w);if(g<.004)vP=vec3(0.,-99.,0.);
  vN=normalize(N);vL=vec3(uv.x*aI.w,y*H,uv.y);vJ=vec4(aJ.x,H,g,aI.w);vTop=p.y;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
export const towerFS = F + lightFns + /* glsl */`
in vec3 vP,vN,vL; in vec4 vJ; in float vTop; out vec4 o; uniform float uWin,uNight;
float bar(float x,float a,float b,float w){return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x));}
void main(){if(uRefl>.5&&vP.y<0.)discard;vec3 n=normalize(vN),v=normalize(uCam-vP);if(!gl_FrontFacing)n=-n;float id=floor(vJ.x*9173.)+floor(vJ.y*31.);float H=vJ.y,k=h11(id*.137),tone=h11(id*.311+3.);
  float up=vP.y-4.;float inCity=smoothstep(72.,60.,length((vP.xz-uCityP.xz)*vec2(.8,1.)));
  // skin: 0 curtain glass, 1 stone with punched windows, 2 dark fins, 3 white bands
  float skin=H<9.?(k<.75?1.:3.):k<.44?0.:k<.64?1.:k<.82?2.:3.;
  vec2 cs=skin<.5?vec2(.23,.29):skin<1.5?vec2(.24,.30):skin<2.5?vec2(.17,.29):vec2(.50,.30);
  vec2 g=vL.xy/cs,fw=fwidth(g)+1e-4,ci=floor(g),cf=fract(g);vec2 w=min(fw*.7,vec2(.5));float far=smoothstep(.45,1.3,max(fw.x,fw.y));
  vec4 hole=skin<.5?vec4(.05,.95,.17,.97):skin<1.5?vec4(.27,.73,.24,.80):skin<2.5?vec4(.24,.76,.08,.94):vec4(.02,.98,.34,.90);
  float glass=mix(bar(cf.x,hole.x,hole.y,w.x)*bar(cf.y,hole.z,hole.w,w.y),(hole.y-hole.x)*(hole.w-hole.z),far);
  float facade=1.-step(.5,vL.z);float plant=skin<2.5?step(abs(mod(ci.y+floor(k*20.),34.)-1.),1.):0.;plant*=step(30.,H);glass*=facade*(1.-plant*.85);
  float raw=facade*smoothstep(1.,.92,vJ.z)*smoothstep(.80,.84,vTop);// top floors still open while it is going up
  vec3 stone=tone<.35?vec3(.46,.41,.34):tone<.6?vec3(.33,.215,.165):tone<.8?vec3(.52,.50,.46):vec3(.30,.29,.28);
  vec3 a=skin<.5?mix(vec3(.13,.14,.155),vec3(.34,.35,.36),step(.6,tone)):skin<1.5?stone:skin<2.5?vec3(.12,.095,.075):vec3(.60,.595,.58);
  if(vL.z>.5)a=vL.z<1.5?vec3(.20,.20,.205):vec3(.42,.43,.45);a=mix(a,vec3(.36,.35,.33),raw);a*=.86+.28*texture(tTile,vec2(vL.x*.07+id*.13,vL.y*.035)).x;
  // neighbours: they shade the lower floors and block the sky from the street
  float shH=3.+(5.+20.*exp(-dot(vP.xz-uCityP.xz,vP.xz-uCityP.xz)/900.))*h12(vec2(floor(vL.x/1.7+.5),id+floor(n.x*2.1+n.z*5.3)))*(1.35-sat(uKeyDir.y*2.));float vis=sunVis(vP)*mix(1.,smoothstep(-.35,.35,up-shH),inCity);float ao=mix(1.,.34+.66*sat(up/18.+.04),inCity);
  vec3 c=a*(uKeyCol*max(dot(n,uKeyDir),0.)*vis+ambient(n)*ao+vec3(1.,.64,.36)*uGlow*(.75*exp(-max(up,0.)*.22)+.16*exp(-max(up,0.)*.022)*inCity));
  // each pane hangs a hair out of true, which is what makes real glass towers shimmer
  vec2 j=(h22(ci+id)-.5)*(1.-far);vec3 tg=normalize(vec3(-n.z,0.,n.x)+1e-5);vec3 gn=normalize(n+tg*j.x*.028+vec3(0.,j.y*.022,0.));float nv=max(dot(gn,v),0.);vec3 r=reflect(-v,gn);float down=smoothstep(.02,-.10,r.y);r.y=abs(r.y);
  vec3 tint=skin<.5?(tone<.4?vec3(.72,.90,1.):tone<.75?vec3(.80,.97,.95):vec3(.95,.93,.88)):vec3(.88,.93,1.);vec3 sky=skyLut(r)*mix(1.,.30,down);float town=inCity*(1.-smoothstep(0.,26.,up+r.y*34.));sky=mix(sky,sky*.30+a*ambient(n)*.35,town*.8);float town2=exp(-max(up,0.)*.030)*(.4+.6*pow(1.-nv,2.));
  float F0=skin<.5?.30:.14;float fr=F0+(1.-F0)*pow(1.-nv,5.);vec3 G=sky*fr*tint+vec3(.020,.024,.028)*ambient(n)*2.;vec3 h=normalize(uKeyDir+v);G+=uKeyCol*vis*pow(max(dot(gn,h),0.),900.)*14.*tint;
  G+=vec3(1.,.70,.42)*uGlow*inCity*town2*(.05+.30*pow(texture(tTile,r.xz*.35+vec2(up*.05,id*.17)).x,6.)*4.);G=mix(G,vec3(.018)*ambient(n),raw);
  // evening: offices go floor by floor, homes window by window; ceilings are brighter than floors
  float office=step(14.,H)*step(tone,.7);float hh=h12(ci+id*1.7),fl=h12(vec2(ci.y,id)),zone=h12(vec2(floor(ci.x/7.),ci.y+id));float occ=mix(.27,mix(.05,.80,step(.60,fl*.55+zone*.45)),office);
  float on=step(1.-occ,hh)*(.18+1.15*pow(h12(ci+21.+id),1.6))*mix(1.,.55+.6*zone,office)*(.55+.45*step(.12,fract(hh*17.+uT*.012)));vec2 iv=(cf-hole.xz)/(hole.yw-hole.xz);on*=mix(.55,1.15,sat(iv.y))*mix(1.,.72,step(.5,h12(ci+5.))*step(iv.y,.45));on=mix(on,occ*.55,far);
  float kel=mix(h12(ci+3.+id),.55*h11(id+8.),office);vec3 wc=kel<.62?mix(vec3(1.,.60,.27),vec3(1.,.76,.48),kel*1.6):vec3(.92,.96,1.);float lit=uWin*mix(.10,1.,uNight);G+=wc*on*lit*1.45*(1.-raw);
  float shop=facade*inCity*smoothstep(.75,.6,vL.y-.3)*step(.25,h12(vec2(floor(vL.x/1.1),id)));G+=mix(vec3(1.,.74,.44),vec3(.80,.90,1.),step(.7,h12(vec2(floor(vL.x/1.1),id+2.))))*shop*lit*1.6;
  c=mix(c,G,glass);
  // crowns and masts
  float crown=step(2.5,vL.z);vec3 cc=k<.5?vec3(1.,.80,.54):k<.8?vec3(.86,.93,1.):vec3(1.,.50,.22);c+=cc*crown*uNight*uWin*.75*step(.35,tone)+cc*facade*step(.55,tone)*step(24.,H)*exp(-max(H*.93-vL.y,0.)*.42)*uNight*uWin*.13*(1.-glass*.6);
  float beacon=step(22.,H)*step(1.5,vL.z)*step(vL.z,2.5)*smoothstep(.975,.99,vTop);c+=vec3(1.,.06,.03)*beacon*uNight*3.5*smoothstep(.2,.9,sin(uT*2.2+id));
  c+=vec3(1.,.78,.50)*raw*step(.86,h12(ci+id))*(1.-far*.7)*(.25+uNight)*1.2; // work lights
  o=vec4(reflFog(c,vP),1.);}`;

// ---------- bridge, piers, boats ----------
export const bridgeVS = F + /* glsl */`in vec3 aK; uniform vec3 uCam; uniform float uPx; out vec3 vP,vN; out vec2 vU;
void main(){vec3 p=position;if(uv.x>1.5&&uv.x<2.5){vec3 d=p-aK;float r=length(d);p=aK+d*max(1.,length(aK-uCam)*uPx*(uv.x>2.2?.20:.55)/r);}vP=p;vN=normal;vU=uv;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
export const bridgeFS = F + lightFns + /* glsl */`in vec3 vP,vN;in vec2 vU;out vec4 o;uniform float uCity,uNight,uWin;
void main(){if(uRefl>.5&&(vP.y<0.||abs(vU.x-2.3)<.1))discard;vec3 n=normalize(vN),v=normalize(uCam-vP);if(dot(n,v)<0.)n=-n;float u=vU.y,m=vU.x;
  // towers first, then the cables, then the deck reaches out from both of them
  float tower=smoothstep(.34,.60,uCity)*27.,reach=min(abs(u+80.),abs(u+142.)),span=smoothstep(.55,.78,uCity)*42.;if(m<.5&&vP.y>tower&&vP.y>9.)discard;if((m>.5&&m<1.5||m<.5&&vP.y<9.)&&reach>span+.7)discard;if(m>1.5&&m<2.5&&reach>smoothstep(.56,.76,uCity)*42.)discard;if(m>2.5&&uCity<.36)discard;
  float grime=texture(tTile,vP.xz*.11+vP.y*.07).x;vec3 a=m<.5?vec3(.47,.085,.040)*(.75+.5*grime):m<1.5?vec3(.055,.056,.060):m<2.5?vec3(.40,.085,.045):vec3(.34,.33,.31)*(.7+.6*grime);
  vec3 c=shade(a,n,vP,.85,sunVis(vP));vec3 h=normalize(uKeyDir+v);if(m<.5)c+=uKeyCol*sunVis(vP)*pow(max(dot(n,h),0.),60.)*.10;
  float far=smoothstep(60.,220.,length(vP-uCam));
  if(m>.5&&m<1.5)c+=vec3(1.,.70,.40)*uNight*uWin*(.07+.20*exp(-pow((fract(u*.33)-.5)*4.,2.)));
  if(m<.5){float rail=step(vP.y,8.4);c+=rail*vec3(1.,.72,.42)*uNight*uWin*mix(2.6*smoothstep(.12,.05,abs(fract(u*.33)-.5)),.55,far);c+=(1.-rail)*vec3(1.,.42,.20)*uNight*uWin*(.34*exp(-(vP.y-8.)*.13)+.05)*(.4+.6*abs(n.x*.3+n.z));}
  if(m>1.5&&m<2.2)c+=vec3(1.,.82,.58)*uNight*uWin*mix(1.9*smoothstep(.30,.12,abs(fract(u*.65)-.5)),.75,far);
  if(m>2.5)c+=vec3(1.,.70,.40)*uNight*uWin*.16*exp(-pow((fract(vP.z*.36)-.5)*3.,2.))*step(.5,n.y);
  o=vec4(reflFog(c,vP),1.);}`;
export const boatVS = F + `in vec4 aA,aB,aC;in vec3 aK;out vec3 vP,vN,vK,vO;out vec2 vU;void main(){vec4 p=vec4(position,1.);vP=vec3(dot(aA,p),dot(aB,p),dot(aC,p));vN=normalize(vec3(dot(aA.xyz,normal),dot(aB.xyz,normal),dot(aC.xyz,normal)));vK=aK;vO=position;vU=uv;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
export const boatFS = F + lightFns + /* glsl */`in vec3 vP,vN,vK,vO;in vec2 vU;out vec4 o;uniform float uNight;
void main(){if(uRefl>.5&&vP.y<0.)discard;vec3 n=normalize(vN),v=normalize(uCam-vP);if(dot(n,v)<0.)n=-n;float m=vU.y,vis=sunVis(vP);vec3 a=vK;if(m<.5&&vO.y<.035)a=mix(a,vec3(.28,.045,.03),.8);
  vec3 c=shade(a,n,vP,.9,vis);if(m>1.5&&m<2.5)c+=a*uKeyCol*vis*max(dot(-n,uKeyDir),0.)*.55;
  if(m>.5&&m<1.5){vec2 g=vec2(vU.x*7.,vO.y*8.);vec2 f=fract(g),fw=fwidth(g);float w=mix(smoothstep(.12,.2,f.x)*smoothstep(.88,.8,f.x)*smoothstep(.28,.36,f.y)*smoothstep(.82,.74,f.y),.34,smoothstep(.4,1.2,max(fw.x,fw.y)));vec3 r=reflect(-v,n);r.y=abs(r.y);vec3 G=skyLut(r)*(.10+.7*pow(1.-max(dot(n,v),0.),4.))+vec3(1.,.72,.42)*uNight*1.5*step(.25,h12(floor(g)));c=mix(c,G,w);}
  if(m>2.5)c=vK*(.15+uNight*7.);
  o=vec4(reflFog(c,vP),1.);}`;

export const shipVS = F + `in vec4 aA,aB,aC;out vec3 vP,vN,vO;void main(){vec4 p=vec4(position,1.);vP=vec3(dot(aA,p),dot(aB,p),dot(aC,p));vN=normalize(vec3(dot(aA.xyz,normal),dot(aB.xyz,normal),dot(aC.xyz,normal)));vO=position;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
export const shipFS = F + lightFns + /* glsl */`in vec3 vP,vN,vO;out vec4 o;uniform float uTraffic;
void main(){vec3 n=normalize(vN),v=normalize(uCam-vP);if(!gl_FrontFacing)n=-n;float nv=max(dot(n,v),0.);vec3 c=shade(vec3(.30,.28,.28),n,vP,1.,sunVis(vP));vec3 r=reflect(-v,n);r.y=abs(r.y);c+=skyLut(r)*(.06+.7*pow(1.-nv,4.));
  float e=smoothstep(.055,.0,abs(vO.x))*step(.0,-vO.y);float wing=smoothstep(.86,.98,abs(vO.x));float eng=smoothstep(-.66,-.86,vO.z)*smoothstep(.42,.1,abs(vO.x));float cab=smoothstep(.02,.0,abs(vO.y-.075))*smoothstep(.1,.3,vO.z)*smoothstep(.75,.6,vO.z);
  c+=(vec3(1.,.72,.42)*(e*.8+cab*1.6)+vec3(1.,.46,.18)*wing*2.2+vec3(.70,.88,1.)*eng*5.)*uTraffic;o=vec4(c,1.);}`;

export const beamVS = F + `uniform vec3 uCityP,uCam;out vec2 vU;out float vZ;void main(){vec3 f=normalize(vec3(uCam.x-uCityP.x,0.,uCam.z-uCityP.z));vec3 r=vec3(f.z,0.,-f.x);float d=length(uCam.xz-uCityP.xz);vU=vec2(position.x,position.y*.5+.5);float w=max(2.6,d*.012);vec3 p=uCityP+r*position.x*w+vec3(0.,60.+vU.y*2200.,0.);vZ=d;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
export const beamFS = F + `in vec2 vU;in float vZ;out vec4 o;uniform float uElev,uLaunch,uT;void main(){float x=abs(vU.x);float c=exp(-x*x*900.)*1.6+exp(-x*7.)*.10*smoothstep(1.,.6,x);float p=pow(.5+.5*sin(vU.y*160.-uT*4.),18.);float f=smoothstep(1.,.55,vU.y);o=vec4(vec3(1.,.78,.50)*c*(uElev*.55+uLaunch*2.0+p*uElev*2.4)*f,0.);}`;
