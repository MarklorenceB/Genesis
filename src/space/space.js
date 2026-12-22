import * as THREE from 'three';
import { fsMaterial, fsTriangle, cameraUniforms, updateCameraUniforms } from '../core/pass.js';
import * as SH from './shaders.js';
import { GC, PP, PR, RINGN } from './particles.js';
import { common } from '../glsl/common.js';
import { starPoints } from '../core/stars.js';

const V = v => ({ value: v });
const PREMUL = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

/** Everything before and after the surface: one continuous coordinate space, no cuts. */
export class Space {
  constructor(baked, q, particles) {
    this.camera = new THREE.PerspectiveCamera(40, 1, .02, 600);
    this.cu = cameraUniforms(); this.t = V(0); this.frame = V(0);
    const base = { ...this.cu, uT: this.t, uFrame: this.frame, tN3: V(baked.noise3) };
    const mk = (fs, u, o) => { const m = fsMaterial(fs, { ...base, ...u }, o); const k = new THREE.Mesh(fsTriangle, m); k.frustumCulled = false; k.visible = false; k.u = m.uniforms; return k; };

    // half-resolution volumetrics
    this.vol = new THREE.Scene();
    this.orbital = mk(SH.orbital, { uAmt: V(0), uCore: V(1), uScale: V(1) }, PREMUL);
    this.fireball = mk(SH.fireball, { uBang: V(0) }, PREMUL);
    this.galaxy = mk(SH.galaxy, { uAmt: V(0), uGC: V(GC) }, PREMUL);
    this.nebula = mk(SH.nebula.replace('NSTEPS', q.nebula), { uAmt: V(0), uCav: V(0), uStar: V(0), tNeb: V(baked.nebula3) }, PREMUL);
    this.vol.add(this.galaxy, this.nebula, this.fireball, this.orbital);

    // full-resolution scene
    this.scene = new THREE.Scene();
    this.bg = mk(SH.background, { uAmt: V(0), uBand: V(0) }, { transparent: true, blending: THREE.NoBlending }); this.bg.renderOrder = 0;
    this.bh = mk(SH.blackhole, { uRs: V(.01), uDisc: V(0), uAmt: V(0), uBand: V(1) }, PREMUL); this.bh.renderOrder = 1;
    this.star = mk(SH.star, { uAmt: V(0), uR: V(1), uTemp: V(5400), uCol: V(1) }, PREMUL); this.star.renderOrder = 2;
    this.planet = mk(SH.planet, { uPP: V(PP), uRN: V(RINGN), uPR: V(PR), uMolten: V(1), uWater: V(0), uLife: V(0), uClouds: V(0), uCity: V(0), uAtm: V(0), uStar: V(1), uAmt: V(0), uRing: V(0), uSpin: V(0) }, PREMUL); this.planet.renderOrder = 4;
    this.volTex = V(null);
    this.volQuad = mk(`precision highp float;in vec2 vUv;out vec4 o;uniform sampler2D tVol;void main(){vec2 t=.8/vec2(textureSize(tVol,0));o=.25*(texture(tVol,vUv+t*vec2(.5,1.))+texture(tVol,vUv+t*vec2(-1.,.5))+texture(tVol,vUv+t*vec2(-.5,-1.))+texture(tVol,vUv+t*vec2(1.,-.5)));}`, { tVol: this.volTex }, PREMUL); this.volQuad.renderOrder = 5;
    this.occluder = new THREE.Mesh(new THREE.SphereGeometry(PR * .998, 128, 96), new THREE.MeshBasicMaterial({ colorWrite: false })); this.occluder.position.copy(PP); this.occluder.renderOrder = -1;
    this.panels = this.makePanels(q.panels, base); this.panels.renderOrder = 3;
    this.starPts = starPoints(q.stars, { uStarI: V(0), uT: this.t, uPxH: V(900), uCam: this.cu.uCam }); this.starPts.renderOrder = .5;
    this.scene.add(this.occluder, this.starPts, this.bg, this.bh, this.star, this.planet, this.volQuad, this.panels);
    // the first particle itself, drawn at full resolution so it is perfectly round
    const pg = new THREE.BufferGeometry(); pg.setDrawRange(0, 1);
    this.one = new THREE.Points(pg, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uCore: V(1), uH: V(900) },
      vertexShader: `precision highp float; uniform float uCore,uH; out float vW; out float vS; void main(){vec4 m=viewMatrix*vec4(0.,0.,0.,1.);gl_Position=projectionMatrix*m;float w=.0052*uCore*projectionMatrix[1][1]*uH*.5/max(-m.z,.01)+uH*.0007;vS=min(w*6.,500.);vW=vS/(2.*w);gl_PointSize=vS;if(m.z>-.02)gl_Position=vec4(2.,2.,2.,1.);}`,
      fragmentShader: `precision highp float; in float vW,vS; uniform float uCore; out vec4 o; void main(){vec2 q=(gl_PointCoord*2.-1.)*vW;float r=dot(q,q);o=vec4(vec3(1.,.95,.88)*uCore*16.*max(exp(-r)-exp(-vW*vW),0.),0.);}` }));
    this.one.frustumCulled = false; this.one.visible = false; this.one.u = this.one.material.uniforms; this.one.renderOrder = 6; this.scene.add(this.one);
    this.particles = particles;
  }
  makePanels(n) {
    const g = new THREE.InstancedBufferGeometry(); const c = new THREE.CylinderGeometry(1, 1, .05, 6, 1); g.index = c.index; g.attributes.position = c.attributes.position; g.attributes.normal = c.attributes.normal;
    const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { a[i * 4] = Math.random(); a[i * 4 + 1] = Math.random(); a[i * 4 + 2] = Math.random(); a[i * 4 + 3] = Math.random(); }
    g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uT: this.t, uSwarm: V(0), uStar: V(1), uCam: this.cu.uCam },
      vertexShader: `${common} in vec4 aR; uniform float uT,uSwarm; out vec3 vN,vP; out vec2 vL; out float vR;
      void basis(vec3 n,out vec3 a,out vec3 b){a=normalize(cross(n,abs(n.y)<.99?vec3(0,1,0):vec3(1,0,0)));b=cross(n,a);}
      void main(){float sh=floor(aR.x*9.);vec3 n=normalize(vec3(h11(sh+1.)-.5,.55*(h11(sh+5.)+.25),h11(sh+9.)-.5)),u,v;basis(n,u,v);
        float R=mix(2.6+sh*.42,1.45+sh*.07,uSwarm*uSwarm);float th=aR.y*TAU+uT*(sh>4.?1.:-1.)*1.1*pow(R,-1.5);
        vec3 c=(u*cos(th)+v*sin(th))*R+n*(aR.z-.5)*(.5+2.4*uSwarm);vec3 up=normalize(-c),x,z;basis(up,x,z);
        float s=(.020+.046*aR.w*aR.w)*(1.+uSwarm*1.5)*smoothstep(aR.w*.75,aR.w*.75+.2,uSwarm*1.1);
        vec3 p=position*s;vec3 w=c+x*p.x+up*p.y+z*p.z;vN=x*normal.x+up*normal.y+z*normal.z;vP=w;vL=position.xz;vR=aR.w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
      fragmentShader: `precision highp float; in vec3 vN,vP; in vec2 vL; in float vR; uniform vec3 uCam; uniform float uStar,uT; out vec4 o;
      void main(){vec3 n=normalize(vN),v=normalize(uCam-vP),l=normalize(-vP);float d=max(dot(n,l),0.);float e=smoothstep(.70,.86,length(vL));float sp=pow(max(dot(reflect(-l,n),v),0.),24.);
        float rim=pow(1.-abs(dot(n,v)),3.);float hub=smoothstep(.16,.04,length(vL));
        vec3 c=vec3(.006,.006,.009)+vec3(1.,.62,.32)*(d*.9+sp*5.+rim*.05)*uStar+vec3(1.,.42,.12)*(e*.30+hub*1.4)*(.6+.4*sin(uT*2.+vR*40.));o=vec4(c,1.);}` });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; mesh.u = m.uniforms; return mesh;
  }
  update(S, t, frame, h) {
    this.t.value = t; this.frame.value = frame; updateCameraUniforms(this.cu, this.camera, h);
    const on = (m, v) => (m.visible = v > .001);
    if (on(this.orbital, Math.max(S.orbital, S.core))) { const u = this.orbital.u; u.uAmt.value = S.orbital; u.uCore.value = S.core; u.uScale.value = S.orbScale; }
    if (on(this.one, S.core)) { this.one.u.uCore.value = S.core; this.one.u.uH.value = h; }
    if (on(this.fireball, S.bang * (1 - S.bangOff))) this.fireball.u.uBang.value = S.bang;
    if (on(this.galaxy, S.galaxy)) this.galaxy.u.uAmt.value = S.galaxy;
    if (on(this.nebula, S.nebula)) { const u = this.nebula.u; u.uAmt.value = S.nebula; u.uCav.value = S.cavity; u.uStar.value = S.starlight; }
    if (on(this.starPts, S.stars)) { this.starPts.u.uStarI.value = S.stars; this.starPts.u.uPxH.value = h; } if (on(this.bg, S.band)) this.bg.u.uBand.value = S.band;
    if (on(this.star, S.star)) { const u = this.star.u; u.uAmt.value = S.star; u.uR.value = S.starR; u.uTemp.value = S.starT; }
    if (on(this.planet, S.planet)) { const u = this.planet.u; u.uAmt.value = S.planet; u.uMolten.value = S.molten; u.uWater.value = S.water; u.uLife.value = S.life; u.uClouds.value = S.clouds; u.uCity.value = S.cityLights; u.uAtm.value = S.atm; u.uRing.value = S.ring; u.uSpin.value = S.spin; }
    this.occluder.visible = S.planet > .5;
    if (on(this.panels, S.panels)) { this.panels.u.uSwarm.value = S.swarm; this.panels.u.uStar.value = S.star; }
    if (on(this.bh, S.bh)) { const u = this.bh.u; u.uAmt.value = Math.min(1, S.bh); u.uRs.value = Math.max(S.rs, .002); u.uDisc.value = S.bhDisc; }
    this.hasVol = this.orbital.visible || this.fireball.visible || this.galaxy.visible || this.nebula.visible; this.volQuad.visible = this.hasVol;
  }
  render(r, target, volRT) {
    if (this.hasVol) { r.setRenderTarget(volRT); r.setClearColor(0, 0); r.clear(); r.render(this.vol, this.camera); this.volTex.value = volRT.texture; }
    r.setRenderTarget(target); r.setClearColor(0, 1); r.clear();
    this.scene.add(this.particles.points); r.render(this.scene, this.camera);
  }
}
