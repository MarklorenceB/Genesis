import * as THREE from 'three';
import { fsVert } from '../glsl/common.js';

const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
export const fsTriangle = tri;

const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

/** Shared per-camera uniforms, so every shader sees one source of truth. */
export function cameraUniforms() {
  return { uInvVP: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uPx: { value: 0.001 } };
}
export function updateCameraUniforms(u, camera, height) {
  camera.updateMatrixWorld();
  u.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  u.uInvVP.value.copy(u.uVP.value).invert();
  u.uCam.value.setFromMatrixPosition(camera.matrixWorld);
  u.uPx.value = 2 * Math.tan(camera.fov * Math.PI / 360) / height;
}

export function fsMaterial(fragmentShader, uniforms = {}, opts = {}) {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: fsVert,
    fragmentShader, uniforms: { uInvVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, ...uniforms },
    depthTest: false, depthWrite: false, ...opts,
  });
}

export class Pass {
  constructor(fragmentShader, uniforms, opts) {
    this.material = fsMaterial(fragmentShader, uniforms, opts);
    this.u = this.material.uniforms;
    this.mesh = new THREE.Mesh(tri, this.material);
    this.mesh.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.mesh);
  }
  render(renderer, target, slice = 0) {
    renderer.setRenderTarget(target, slice);
    renderer.render(this.scene, cam);
  }
}

export function rt(w, h, o = {}) {
  return new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, generateMipmaps: false, ...o,
  });
}
