import { common, stars } from '../glsl/common.js';
const head = /* glsl */`precision highp float; precision highp sampler3D; ${common}
in vec2 vUv; in vec3 vRay; out vec4 o; uniform vec3 uCam; uniform float uT,uFrame; uniform sampler3D tN3;`;

// ACT I — superposed hydrogen-like eigenstates evolving under their own energies: |psi|^2 as light.
export const orbital = head + /* glsl */`
uniform float uAmt,uCore,uScale,uPx;
void main(){vec3 rd=normalize(vRay),ro=uCam;vec2 h=iSphere(ro,rd,1.5*uScale);vec3 col=vec3(0.);
  if(h.y>0.&&uAmt>0.){h.x=max(h.x,0.);const int N=44;float ds=(h.y-h.x)/float(N);float t=h.x+ds*ign(gl_FragCoord.xy,uFrame);
    mat2 ra=rot(uT*.11),rb=rot(.5+uT*.07);
    for(int i=0;i<N;i++){vec3 p=(ro+rd*t)*36./uScale;t+=ds;p.xz*=ra;p.xy*=rb;float r=length(p)+1e-4,c=p.y/r,s2=1.-c*c,ph=atan(p.z,p.x);
      float a1=exp(-r*.95)*1.1;
      float a2=r*exp(-r*.5)*c*.30;
      float a3=r*r*exp(-r/3.)*(3.*c*c-1.)*.024;
      float a4=r*r*exp(-r/3.)*s2*cos(2.*ph)*.034;
      float a5=r*r*r*exp(-r*.25)*c*(5.*c*c-3.)*.00125*2.;
      float w2=.5+.5*sin(uT*.23),w3=.5+.5*sin(uT*.17+2.),w4=.5+.5*sin(uT*.19+4.);
      vec2 z=vec2(a1,0.);
      z+=a2*w2*vec2(cos(uT*.9),sin(uT*.9));z+=a3*w3*vec2(cos(uT*1.3),sin(uT*1.3));z+=a4*w4*vec2(cos(-uT*1.3),sin(-uT*1.3));z+=a5*vec2(cos(uT*1.6),sin(uT*1.6));
      float d=dot(z,z)*(.45+.55*cos(r*1.55-uT*1.1)*cos(r*1.55-uT*1.1));float q=atan(z.y,z.x);
      vec3 tint=mix(vec3(1.,.50,.16),vec3(.10,.30,1.),smoothstep(-.25,.25,cos(q+r*.12)));d*=d*3.2/(d+.05);
      col+=tint*d*ds*(1.-smoothstep(.75,1.5,r/36.));}
    col*=uAmt*8.;}
  float dd=length(cross(rd,-ro))*step(0.,dot(rd,-ro));  col+=vec3(1.,.95,.88)*uCore*(.00016/(dd*dd+.0006)+.0022/(dd+.05));
  o=vec4(col,0.);}`;

// ACT II — the opaque plasma, then recombination: the fog clears and leaves the microwave background.
export const fireball = head + /* glsl */`
uniform float uBang;
vec3 bx(vec3 q,float b){vec3 w=(vec3(texture(tN3,q*.31+b).g,texture(tN3,q*.31+.4).a,texture(tN3,q*.31+.7-b).g)-.5)*1.1;
  float r1=1.-abs(texture(tN3,q*.40+w*.5+vec3(0.,b*.8,0.)).g*2.-1.);float r2=1.-abs(texture(tN3,q*.95+w*1.3).a*2.-1.);float r3=1.-abs(texture(tN3,q*2.1+w*1.7-b).g*2.-1.);
  return vec3(r1*r1*.62+r2*r2*r2*.38,r2,r3);}
void main(){vec3 rd=normalize(vRay),ro=uCam;float b=uBang;float R=1.9*exp(9.6*b)*(1.-exp(-b*70.));R=R/(1.+R/90.);
  vec3 col=vec3(0.);float T=1.;float op=1.-smoothstep(.15,.29,b);
  if(op>.002&&R>.01){vec2 h=iSphere(ro,rd,R*1.25);if(h.y>0.){h.x=max(h.x,0.);const int N=40;float ds=min(h.y-h.x,R*1.9)/float(N);float t=h.x+ds*ign(gl_FragCoord.xy,uFrame);
    float cool=exp(-b*7.);
    for(int i=0;i<N;i++){vec3 p=ro+rd*t;t+=ds;vec3 q=p/R;float r=length(q);vec3 nn=bx(q,b);float n=nn.x;
      float edge=1.-smoothstep(.55+n*.55,.66+n*.66,r);float d=edge*(.12+3.6*smoothstep(.50,.92,n))*op;
      float vein=smoothstep(.86,.995,nn.y)*.75+smoothstep(.88,.995,nn.z)*.5;float hot=sat(vein*(1.05-.35*r)+smoothstep(.70,.10,r)*.8+cool*cool*.30);float te=950.+hot*(2300.+15000.*cool*cool*cool);
      float a=1.-exp(-d*ds/R*7.5);col+=T*a*(vec3(.42,.040,.006)*(.04+n*n*.9)+blackbody(te)*9.*hot*hot*hot)*(.45+1.5*cool);T*=1.-a;if(T<.01)break;}}
    float along=dot(rd,-ro);float dc=length(ro+rd*max(along,0.))/R;col+=vec3(1.,.72,.45)*exp(-dc*dc*7.)*exp(-b*26.)*9.*T;float sh=exp(-pow((dc-1.42)/.035,2.))*.5*step(0.,along);col+=vec3(.55,.75,1.)*sh*exp(-b*15.)*T;}
  float c=smoothstep(.15,.28,b)*exp(-max(b-.32,0.)*8.);
  if(c>.002){float n=(texture(tN3,rd*.42+.2).g-.5)*.9+(texture(tN3,rd*1.05+.4).a-.5)*.75+(texture(tN3,rd*2.6).g-.5)*.4;float v=n*4.2;
    vec3 cm=mix(vec3(.012,.018,.055),vec3(.40,.085,.016),smoothstep(-.9,.6,v))+vec3(1.3,.62,.22)*pow(sat(v*.95),2.5)+vec3(.02,.05,.15)*pow(sat(-v*.9),2.);col+=T*c*.42*cm;}
  o=vec4(col,1.-T);}`;

// ACT IV — dust lanes and unresolved starlight in the disc.
export const galaxy = head + /* glsl */`
uniform float uAmt; uniform vec3 uGC;
void main(){vec3 rd=normalize(vRay),ro=uCam-uGC;vec3 col=vec3(0.);float T=1.;const float H=1.9;
  float t0=(-H-ro.y)/rd.y,t1=(H-ro.y)/rd.y;float a=min(t0,t1),b=max(t0,t1);vec2 s=iSphere(ro,rd,30.);a=max(max(a,s.x),0.);b=min(b,s.y);
  if(b>a){const int N=28;float ds=(b-a)/float(N);float t=a+ds*ign(gl_FragCoord.xy,uFrame);
    for(int i=0;i<N;i++){vec3 p=ro+rd*t;t+=ds;float r=length(p.xz);
      float th=atan(p.z,p.x);float spin=uT*.35*0.;
      float ph=2.*(th+r*.300+.62);if(abs(p.y)>1.25&&r>5.)continue;vec4 q4=texture(tN3,p*.13);float n=texture(tN3,vec3(p.x*.05,p.y*.10,p.z*.05)).g,n2=q4.r,n3=q4.b;
      ph+=(n-.5)*4.2;
      float arm=pow(max(.5-.5*cos(ph),0.),2.2);float lane=pow(max(.5-.5*cos(ph+.95),0.),5.);
      float th0=.16+.012*r;float vz=exp(-abs(p.y)/th0);float core=exp(-dot(p*vec3(1.,1.45,1.),p*vec3(1.,1.45,1.))*.16);
      float disc=exp(-r*.150)*vz*smoothstep(30.,22.,r);
      vec3 em=mix(vec3(1.,.74,.48),vec3(.42,.58,1.),smoothstep(2.,11.,r))*disc*(.10+1.5*arm*(.3+n2))*.80;
      em+=vec3(1.,.22,.30)*disc*pow(arm,3.)*smoothstep(.60,.80,n2)*smoothstep(3.,6.,r)*1.5;
      em+=vec3(1.,.70,.42)*core*1.25;
      float du=exp(-abs(p.y)/(th0*.55))*smoothstep(1.,4.,r)*exp(-r*.055)*(lane*1.4+.35*arm)*smoothstep(.38,.72,n2*.75+n3*.35)*smoothstep(30.,20.,r);
      vec3 ex=du*vec3(.75,1.05,1.45)*2.1;
      float tr=exp(-luma(ex)*ds);col+=T*em*ds*uAmt;T*=mix(1.,tr,uAmt);}}
  o=vec4(col,1.-T);}`;

// ACT V — an emission nebula carved by the star inside it. O III near the source, H-alpha at the ionisation front.
export const nebula = head + /* glsl */`
uniform float uAmt,uCav,uStar;
uniform sampler3D tNeb;
void main(){vec3 rd=normalize(vRay),ro=uCam;vec2 h=iSphere(ro,rd,19.);vec3 col=vec3(0.);float T=1.;
  if(h.y>0.&&uAmt>.001){h.x=max(h.x,0.);const int N=NSTEPS;float ds=(h.y-h.x)/float(N);float t=h.x+ds*ign(gl_FragCoord.xy,uFrame);float open=smoothstep(3.,9.,uCav);
    for(int i=0;i<N;i++){vec3 p=ro+rd*t;float r2=dot(p,p),r=sqrt(r2);t+=ds;vec4 B=texture(tNeb,p/39.+.5);
      float gl=1./(r2*.55+2.);col+=T*mix(vec3(.16,.62,.74),vec3(.9,.24,.20),smoothstep(2.,11.,r))*gl*smoothstep(.35,.75,B.z)*.055*ds*uAmt*(.10+uStar);
      float env=smoothstep(uCav,uCav+3.4,r+B.y)*smoothstep(19.,8.,r);if(B.x*env<.01)continue;
      float e1=texture(tN3,p*.155).b,e2=texture(tN3,p*.43+B.z*.6).b;float d=B.x-(1.-e1)*.20-(1.-e2)*.13;if(d>0.)d-=(1.-texture(tN3,p*1.15).b)*.055;d=sat(d*3.6)*env;
      if(d<.004)continue;
      vec3 l=-p/r;float tr=exp(-B.w*1.9*(1.-open*.7));float flux=(.05+uStar)*tr*38./(r2+5.);float ph=.25+hg(dot(rd,l),.55)*4.5;
      vec3 oiii=vec3(.05,.52,.60),ha=vec3(1.,.13,.10),sii=vec3(1.,.42,.10);
      float front=exp(-d*3.0);vec3 em=mix(oiii,ha,smoothstep(2.5,7.5,r+d*2.));em=mix(em,sii,smoothstep(.22,.75,d)*.75);
      vec3 S=em*flux*(front*1.25+.05)+vec3(1.,.66,.40)*flux*ph*.15*(.3+front)+vec3(.0045,.0050,.0125)*(1.+uStar*.8);
      S+=vec3(.9,.10,.12)*sat(.35+.65*B.x)*front*smoothstep(.62,.40,B.z)*.10+vec3(.05,.16,.50)*front*smoothstep(.42,.66,B.z)*.11; // young clusters already glow inside the cloud
      float a=1.-exp(-d*ds*2.6*uAmt);col+=T*a*S;T*=1.-a;if(T<.012)break;}}
  o=vec4(col,1.-T);}`;

export const background = head + stars + /* glsl */`
uniform float uAmt,uPx,uBand;
void main(){vec3 rd=normalize(vRay);vec3 c=vec3(0.);
  vec3 n=normalize(vec3(.35,.86,-.37));float b=dot(rd,n);float g=exp(-b*b*22.);float f=texture(tN3,rd*.55+.1).g,f2=texture(tN3,rd*1.7).r;
  float du=smoothstep(.40,.66,f*.55+f2*.5)*exp(-b*b*140.);
  c+=mix(vec3(.34,.40,.62),vec3(.95,.68,.46),smoothstep(.2,.9,dot(rd,normalize(vec3(1.,-.2,.6)))))*g*(.25+f*1.1)*(1.-du*.85)*.040*uBand;
  o=vec4(c,1.);}`;

// The star: granulated photosphere, limb darkening, streaming corona.
export const star = head + /* glsl */`
uniform float uAmt,uR,uTemp,uCol;
void main(){vec3 rd=normalize(vRay),ro=uCam;vec3 c=vec3(0.);float al=0.;float D=length(ro);
  vec2 h=iSphere(ro,rd,uR);float along=dot(rd,-ro);float d=length(ro+rd*max(along,0.));
  if(h.x>0.&&h.x<1e8){vec3 n=(ro+rd*h.x)/uR;float mu=dot(n,-rd);
    vec3 q=n;q.xz*=rot(uT*.05);vec3 w=vec3(texture(tN3,q*.9+uT*.004).g,texture(tN3,q*.9+.4).a,texture(tN3,q*.9+.7-uT*.004).g)-.5;
    float near=smoothstep(14.,6.,D);float g=mix(.55,texture(tN3,q*1.25+w*.30+uT*.006).b*.65+texture(tN3,q*2.9+w*.3).b*.35,near),g2=texture(tN3,q*.55+w*.25).g;
    float spot=smoothstep(.36,.26,g2);float te=uTemp*(.86+.26*g+.10*(g2-.5))*(1.-.16*spot);
    c=blackbody(te)*(.8+2.6*pow(max(mu,0.),.7))*(.30+2.1*g*g)*uAmt;c+=vec3(1.,.30,.06)*pow(1.-mu,2.5)*.5*uAmt;al=sat(uAmt*3.);}
  if(along>0.){float e=max(d-uR,0.)/uR;vec3 q=normalize(ro+rd*along);float s=texture(tN3,q*.65+vec3(uT*.004)).g*.6+texture(tN3,q*1.8-vec3(0,uT*.007,0)).g*.4;
    float ray=pow(s*1.55,3.4);float cor=exp(-e*2.6)*.75*ray+exp(-e*.75)*.12*ray+.022/(e*e+.12)+.010/(e+.2);
    c+=blackbody(uTemp*1.05)*cor*uAmt*(1.-al)*uCol;}
  o=vec4(c,al);}`;

// ACT VI — one world, four ages: magma, ocean, forest, city light. Rayleigh/Mie integrated along the view ray.
export const planet = head + /* glsl */`
uniform vec3 uPP,uRN;uniform float uPR,uMolten,uWater,uLife,uClouds,uCity,uAtm,uStar,uAmt,uRing,uSpin;
const float AT=1.055;const vec3 BR=vec3(4.4,10.2,24.)*1.05;const float BM=5.;const vec3 BO=vec3(1.3,2.4,.2);
float H(vec3 p){vec3 w=vec3(texture(tN3,p*.21+.1).g,texture(tN3,p*.21+.5).a,texture(tN3,p*.21+.8).g)-.5;
  return texture(tN3,p*.235+w*.50+.05).g*.66+texture(tN3,p*.83+w*.4).a*.24+texture(tN3,p*3.3).g*.10;}
float Hd(vec3 p){return H(p)+(texture(tN3,p*9.).g-.5)*.030;}
float cloud(vec3 p){vec3 q=p;q.xz*=rot(uT*.006);vec3 w=vec3(texture(tN3,q*.40+.2).g,texture(tN3,q*.40+.6).a,texture(tN3,q*.40+.9).g)-.5;
  q+=w*vec3(.75,.24,.75);float n=texture(tN3,q*vec3(.42,.95,.42)).r*.62+texture(tN3,q*vec3(1.5,2.4,1.5)+w).r*.30+texture(tN3,q*5.2).b*.12;
  return smoothstep(.40,.66,n+.05*cos(p.y*7.))*uClouds;}
float ringD(float r){if(r<1.42||r>2.45)return 0.;float n=.35+.65*smoothstep(.35,.6,texture(tN3,vec3(r*uPR*.42,.13,.77)).g);
  n*=.55+.45*texture(tN3,vec3(r*2.9,.4,.2)).g*1.8;n*=1.-.96*smoothstep(.012,.0,abs(r-2.02)-.008);return n*smoothstep(1.42,1.50,r)*smoothstep(2.45,2.38,r);}
void main(){vec3 rd=normalize(vRay),ro=(uCam-uPP)/uPR;vec3 L=normalize(-uPP);vec3 col=vec3(0.);float al=0.;
  vec2 bs=iSphere(ro,rd,2.5);if(bs.y<0.){o=vec4(0.);return;}
  vec2 g=iSphere(ro,rd,1.);bool hit=g.x>0.&&g.x<1e8;vec3 sunC=vec3(1.,.93,.82)*3.4*uStar;
  if(hit){vec3 n=ro+rd*g.x;vec3 q=n;q.xz*=rot(uSpin);float dist=g.x;
    float h=Hd(q);float e=mix(.004,.012,sat(dist*.25));vec3 t1=normalize(cross(q,vec3(.12,1.,.07))),t2=cross(q,t1);
    vec2 gr=vec2(Hd(q+t1*e)-h,Hd(q+t2*e)-h)/e;
    float sea=mix(.30,.503,uWater);float land=smoothstep(-.002,.004,h-sea);float alt=sat((h-sea)*5.);
    float bump=mix(.07,.24,land);vec3 bn=normalize(q-(t1*gr.x+t2*gr.y)*bump);bn.xz*=rot(-uSpin);
    float mu=dot(n,L);float nl=max(dot(bn,L),0.)*smoothstep(-.12,.10,mu);
    float lat=abs(q.y);float wet=texture(tN3,q*.7+.33).g;
    vec3 dry=mix(vec3(.42,.27,.17),vec3(.56,.42,.29),wet);vec3 rock=mix(vec3(.19,.16,.17),vec3(.34,.29,.29),texture(tN3,q*4.).g);
    vec3 veg=mix(vec3(.24,.030,.045),vec3(.48,.085,.075),texture(tN3,q*5.).g);
    float lf=uLife*smoothstep(.36,.52,wet+.16*(1.-lat)-alt*.2)*smoothstep(.62,.18,alt);
    vec3 a=mix(mix(dry,veg,lf),rock,smoothstep(.34,.70,alt+length(gr)*.10));
    float ice=smoothstep(.80,.90,lat+(wet-.5)*.32+alt*.16)*uWater;a=mix(a,vec3(.80,.85,.90),max(ice,smoothstep(.72,.90,alt)*uWater));
    float dep=sat((sea-h)*9.);vec3 oc=mix(vec3(.045,.19,.20),vec3(.006,.030,.060),pow(dep,.45));oc=mix(oc,vec3(.75,.82,.88),ice);
    a=mix(oc,a,land);
    float rs=1.;{float dN=dot(L,uRN);float t=-dot(n,uRN)/dN;if(t>0.){rs=1.-.72*uRing*ringD(length(n+L*t));}}
    float cl=cloud(n);float cs=cloud(normalize(n+L*.022));
    vec3 sT=exp(-(BR*.012*1.6+.02)*1./max(mu+.10,.05)*.9*uAtm);
    col=a*sunC*sT*nl*rs*(1.-cs*.72)*1.35+a*vec3(.10,.16,.26)*.22*uStar*smoothstep(-.2,.4,mu)*uAtm;
    vec3 hv=normalize(L-rd);float sp=pow(max(dot(normalize(mix(n,bn,.25)),hv),0.),240.)*2.6+pow(max(dot(n,hv),0.),34.)*.12;
    col+=sunC*sT*sp*(1.-land)*(1.-ice)*uWater*(1.-cl)*rs*step(0.,mu);
    // magma ocean and cooling crust
    if(uMolten>.001){vec3 mw=vec3(texture(tN3,q*.8+uT*.0012).g,texture(tN3,q*.8+.4).a,texture(tN3,q*.8+.7).g)-.5;
      float c1=abs(texture(tN3,q*.62+mw*.42).g-.5)*2.,c2=abs(texture(tN3,q*1.9+mw*.6).a-.5)*2.,c3=texture(tN3,q*4.4+mw).b;
      float crack=1.-smoothstep(0.,mix(.02,.40,uMolten*uMolten),min(c1,c2*1.4)*(.65+.7*c3));
      float te=mix(850.,2500.,uMolten)*(.55+.62*crack);vec3 lava=blackbody(te)*pow(te/2050.,6.)*(.03+crack*crack*1.25)*2.0;
      vec3 crust=vec3(.035,.028,.028)*(sunC*nl*.6)*(1.+c3);col=mix(col,crust+lava,smoothstep(0.,.35,uMolten));}
    vec3 cc=vec3(.94,.95,.97)*sunC*mix(sT,vec3(1.),.35)*smoothstep(-.10,.35,mu)*(.42+.58*sat(1.-(cs-cl)*1.4))*rs*.74;col=mix(col,cc+vec3(.004,.006,.010),cl*.95);
    // the cosmic web, repeated as streets
    if(uCity>.001){float nt=smoothstep(.10,-.10,mu)*land;vec3 cw=q+(vec3(texture(tN3,q*2.).g,texture(tN3,q*2.+.4).a,texture(tN3,q*2.+.7).g)-.5)*.10;
      float r1=1.-sat(abs(texture(tN3,cw*1.15+.2).g-.5)*15.),r2=1.-sat(abs(texture(tN3,cw*3.4+.6).g-.5)*11.);
      float pop=smoothstep(.38,.62,texture(tN3,q*.55+.77).g)*smoothstep(.55,.1,alt);float tw=texture(tN3,q*19.).b;float hub=pow(sat(texture(tN3,q*2.6+.15).b*1.25),7.);
      r1*=r1*r1;r2*=r2*r2;float sp2=smoothstep(.45,.95,texture(tN3,q*33.).b*tw*1.9);col+=mix(vec3(1.,.50,.17),vec3(1.,.82,.60),hub)*(r1*.75+r2*.45+hub*1.6+.03)*(.15+2.6*sp2)*pop*nt*uCity*1.25*(1.-cl*.72);}
    al=1.;}
  // atmosphere
  vec2 at=iSphere(ro,rd,AT);if(at.y>0.&&uAtm>.001){float a=max(at.x,0.),b=hit?g.x:at.y;const int N=14;float ds=(b-a)/float(N);vec3 od=vec3(0.),R=vec3(0.),M=vec3(0.);float t=a+ds*(.3+.4*ign(gl_FragCoord.xy,uFrame));
    for(int i=0;i<N;i++){vec3 p=ro+rd*t;t+=ds;float ht=length(p)-1.;vec3 d=vec3(exp(-ht/.0125),exp(-ht/.004),max(0.,1.-abs(ht-.03)/.018));vec3 dd=d*ds;od+=dd;
      float b2=dot(p,L);float pc=length(p-L*b2);float sv=b2>0.?1.:smoothstep(.992,1.008,pc);if(sv<=0.)continue;
      vec2 s=iSphere(p,L,AT);vec3 ol=vec3(0.);float sd=s.y/4.;for(int j=0;j<4;j++){float h2=max(length(p+L*sd*(float(j)+.5))-1.,0.);ol+=vec3(exp(-h2/.0125),exp(-h2/.004),max(0.,1.-abs(h2-.03)/.018))*sd;}
      vec3 tt=exp(-(BR*(od.x+ol.x)+BM*1.1*(od.y+ol.y)+BO*(od.z+ol.z)));R+=tt*dd.x*sv;M+=tt*dd.y*sv;}
    float mu=dot(rd,L);vec3 S=(R*BR*(3./(16.*PI))*(1.+mu*mu)+M*BM*min(hg(mu,.76),2.5))*sunC*2.1*uAtm;
    vec3 tv=exp(-(BR*od.x+BM*od.y+BO*od.z)*uAtm);col=col*tv+S+vec3(1.,.25,.06)*od.y*uMolten*2.4*(hit?1.:1.);al=max(al,1.-tv.g);}
  // continuous ring sheet beneath the ring particles
  if(uRing>.001){float t=-dot(ro,uRN)/dot(rd,uRN);if(t>0.&&(!hit||t<g.x)){vec3 p=ro+rd*t;float r=length(p);float d=ringD(r)*uRing;if(d>0.){
      float b=dot(p,L);float sh=b<0.?smoothstep(.97,1.03,length(p-L*b)):1.;float mu=dot(rd,L);
      float lit=dot(L,uRN)*dot(-rd,uRN)>0.?1.:.55;vec3 rc=mix(vec3(.66,.52,.40),vec3(.60,.62,.64),texture(tN3,vec3(r*1.7,.2,.6)).g*1.2-.1);
      vec3 c=rc*sunC*(.26*lit+hg(mu,.72)*.40)*sh;float a=d*.62;col=mix(col,c,a);al=max(al,a);}}}
  o=vec4(col*uAmt,al*uAmt);}`;

// ACT X — null geodesics around a Schwarzschild black hole, with a Doppler-beamed accretion disc.
export const blackhole = head + stars + /* glsl */`
uniform float uRs,uDisc,uAmt,uPx,uBand;
vec3 bg(vec3 d){vec3 c=starfield(d,max(uPx*1.05,.0009));vec3 n=normalize(vec3(.35,.86,-.37));float b=dot(d,n);float f=texture(tN3,d*.55+.1).g;
  return c+mix(vec3(.34,.40,.62),vec3(.95,.68,.46),.4)*exp(-b*b*22.)*(.2+f)*.04;}
void main(){vec3 rd=normalize(vRay);vec3 p=uCam/uRs;vec3 col=vec3(0.);float T=1.;float r0=length(p);
  if(r0<1.){o=vec4(0.,0.,0.,1.);return;}
  const float BR=26.;vec2 h=iSphere(p,rd,BR);bool in_=h.y>0.;if(in_){p+=rd*max(h.x,0.);
    vec3 v=rd;vec3 hv=cross(p,v);float h2=dot(hv,hv);float j=ign(gl_FragCoord.xy,uFrame);bool cap=false;
    for(int i=0;i<150;i++){float r=length(p);if(r<1.01){cap=true;break;}if(r>BR+.5&&dot(p,v)>0.)break;
      float dt=clamp(.13*(r-.75),.03,1.6);if(i==0)dt*=.4+.6*j;
      vec3 a=-1.5*h2*p/(r*r*r*r*r);vec3 v1=v+a*dt*.5;vec3 q=p+v1*dt;float rq=length(q);v=v1-1.5*h2*q/(rq*rq*rq*rq*rq)*dt*.5;
      if(p.y*q.y<0.){vec3 x=mix(p,q,p.y/(p.y-q.y));float rr=length(x);
        if(rr>2.6&&rr<13.){float an=atan(x.z,x.x);float om=pow(rr,-1.5);
          float ph=an-uT*2.6*om;vec3 s=vec3(cos(ph)*rr,rr*.35,sin(ph)*rr);
          float lane=texture(tN3,vec3(rr*.42,.31,ph*0.+.5)).g;float n=texture(tN3,s*vec3(.05,.4,.05)).g*.55+texture(tN3,s*vec3(.17,1.1,.17)).r*.55;
          float den=smoothstep(2.6,3.3,rr)*smoothstep(13.,6.,rr)*(.10+1.5*smoothstep(.36,.80,n*.65+lane*.42));
          vec3 kv=normalize(vec3(-x.z,0.,x.x))*sqrt(.5/rr)*1.0;float g=sqrt(max(1.-1.5/rr,.02))/(1.+dot(normalize(v),kv));
          float te=5600.*pow(rr/3.,-.78)*g;float I=pow(g,3.2)*pow(3./rr,1.8)*3.0;
          float al=sat(den*1.15)*uDisc;col+=T*al*blackbody(te)*I;T*=1.-al*.86;}}
      p=q;if(T<.01)break;}
    if(cap)T=0.;rd=normalize(v);}
  col+=T*bg(rd);o=vec4(col*uAmt,uAmt);}`;
