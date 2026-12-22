// Shared GLSL. Everything visual in the film is derived from these few functions.
export const common = /* glsl */`
#ifndef PI
#define PI 3.14159265359
#endif
#define TAU 6.28318530718
#define sat(x) clamp(x,0.,1.)
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float ign(vec2 px,float f){px+=5.588238*mod(f,64.);return fract(52.9829189*fract(dot(px,vec2(.06711056,.00583715))));}
float remap(float v,float a,float b,float c,float d){return c+(v-a)/(b-a)*(d-c);}
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
// Planckian locus (Krystek) -> linear sRGB, normalised to peak 1
vec3 blackbody(float T){
  T=clamp(T,900.,40000.);
  float u=(0.860117757+1.54118254e-4*T+1.28641212e-7*T*T)/(1.+8.42420235e-4*T+7.08145163e-7*T*T);
  float v=(0.317398726+4.22806245e-5*T+4.20481691e-8*T*T)/(1.-2.89741816e-5*T+1.61456053e-7*T*T);
  float d=2.*u-8.*v+4.; float x=3.*u/d,y=2.*v/d;
  vec3 X=vec3(x/y,1.,(1.-x-y)/y);
  vec3 c=mat3(3.2406,-.9689,.0557,-1.5372,1.8758,-.2040,-.4986,.0415,1.0570)*X;
  c=max(c,0.); return c/max(c.r,max(c.g,c.b));
}
float hg(float c,float g){float g2=g*g;return (1.-g2)/(4.*PI*pow(max(1.+g2-2.*g*c,1e-4),1.5));}
vec2 iSphere(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;if(h<0.)return vec2(1e9,-1e9);h=sqrt(h);return vec2(-b-h,-b+h);}
`;

// Fullscreen triangle vertex shader, provides vUv and a world-space ray.
export const fsVert = /* glsl */`
out vec2 vUv; out vec3 vRay;
uniform mat4 uInvVP; uniform vec3 uCam;
void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.);
  vec4 f=uInvVP*vec4(position.xy,1.,1.); vRay=f.xyz/f.w-uCam; }`;

// Hashed procedural starfield on the direction sphere; stable under rotation.
export const stars = /* glsl */`
vec3 starLayer(vec3 d,float n,float dens,float t,float px){
  vec3 p=d*n; vec3 i=floor(p); vec3 col=vec3(0.);
  for(int x=0;x<2;x++)for(int y=0;y<2;y++)for(int z=0;z<2;z++){
    vec3 c=i+vec3(x,y,z)-step(fract(p),vec3(.5)); vec3 h=h33(c+n);
    if(h.x>dens)continue;
    vec3 s=normalize(c+.5+(h33(c*1.7+n)-.5)*.6);
    float a=length(cross(d,s)); if(dot(d,s)<0.)continue;
    float m=pow(h.y,9.)*7.+.10; float w=px*(.75+.35*m*.3);
    float tw=1.-.35*t*sin(h.z*90.+t*40.*(h.y+.3));
    col+=blackbody(3000.+h.z*h.z*16000.)*m*exp(-a*a/(w*w))*tw;
  } return col; }
vec3 starfield(vec3 d,float px){ return starLayer(d,38.,.30,0.,px)*1.4+starLayer(d,90.,.35,0.,px)*.35; }
`;
