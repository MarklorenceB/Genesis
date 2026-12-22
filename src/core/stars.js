import * as THREE from 'three';
import { common } from '../glsl/common.js';

/** Background stars as true points: crisp at any resolution and almost free, on both sides of the sky. */
export function starPoints(n, uniforms, { atmosphere = '', declare = '' } = {}) {
  const g = new THREE.BufferGeometry(); g.setDrawRange(0, n);
  const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms,
    vertexShader: `precision highp float; precision highp sampler3D; ${common} uniform float uStarI,uT,uPxH; uniform vec3 uCam; ${declare} out vec3 vC;
    void main(){float i=float(gl_VertexID);vec3 h=h33(vec3(i*.37+.5,i*.113,7.1)),k=h33(vec3(3.7,i*.291,i*.173+.9));float z=h.x*2.-1.,a=h.y*TAU,s=sqrt(1.-z*z);vec3 d=vec3(s*cos(a),z,s*sin(a));
      float m=.05+pow(k.x,16.)*5.+pow(k.x,4.)*.32;vec3 c=blackbody(3000.+k.y*k.y*15000.)*m;c*=1.-.35*TWINKLE*sin(uT*(3.+k.z*9.)+k.z*50.);${atmosphere}
      vec4 p=projectionMatrix*viewMatrix*vec4(uCam+d,1.);gl_Position=vec4(p.xy,p.w*.999999,p.w);float px=uPxH/950.;float sz=(1.7+1.5*pow(k.x,16.))*max(px,.6);vC=c*uStarI*2.6;gl_PointSize=sz*2.2+1.;if(dot(vC,vec3(1.))<.002)gl_Position=vec4(2.,2.,2.,1.);}`.replace('TWINKLE', atmosphere ? '1.' : '0.'),
    fragmentShader: `precision highp float; in vec3 vC; out vec4 o; void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;o=vec4(vC*(exp(-r*7.)*1.4+exp(-r*2.5)*.10*(1.-r)),0.);}` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.u = m.uniforms; return p;
}
