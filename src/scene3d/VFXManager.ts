import * as THREE from 'three';
import { rand } from './Toon';

// GPU points with cartoon shapes: 4-point stars for sparks, rimmed bubbles for smoke.
const VERT = /* glsl */ `
attribute float size;
attribute float alpha;
attribute vec3 pcolor;
uniform float uScale;
varying float vA;
varying vec3 vC;
void main(){
  vA = alpha; vC = pcolor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = max(0.0, size * uScale / -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
precision mediump float;
uniform int uShape;
varying float vA;
varying vec3 vC;
void main(){
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  if (uShape == 0) {
    float s = pow(abs(p.x), 0.55) + pow(abs(p.y), 0.55);
    if (s > 1.0) discard;
    gl_FragColor = vec4(vC, vA);
  } else {
    float r = length(p);
    if (r > 1.0) discard;
    float rim = smoothstep(0.65, 0.95, r);
    gl_FragColor = vec4(vC, vA * (0.22 + 0.7 * rim));
  }
}`;

class ParticlePool {
  readonly points: THREE.Points;
  private n: number;
  private pos: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  private alpha: Float32Array;
  private vel: Float32Array;
  private life: Float32Array;
  private maxLife: Float32Array;
  private size0: Float32Array;
  private grav: Float32Array;
  private drag: Float32Array;
  private cursor = 0;
  private geo: THREE.BufferGeometry;
  private mat: THREE.ShaderMaterial;
  private fadeSize: boolean;

  constructor(n: number, shape: number, additive: boolean, fadeSize: boolean) {
    this.n = n;
    this.fadeSize = fadeSize;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.alpha = new Float32Array(n);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.maxLife = new Float32Array(n).fill(1);
    this.size0 = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uScale: { value: 600 }, uShape: { value: shape } },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
  }

  setScale(s: number) {
    this.mat.uniforms.uScale.value = s;
  }

  emit(p: THREE.Vector3, v: THREE.Vector3, color: THREE.Color, size: number, life: number, grav = 0, drag = 1) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.n;
    this.pos[i * 3] = p.x;
    this.pos[i * 3 + 1] = p.y;
    this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = v.x;
    this.vel[i * 3 + 1] = v.y;
    this.vel[i * 3 + 2] = v.z;
    this.col[i * 3] = color.r;
    this.col[i * 3 + 1] = color.g;
    this.col[i * 3 + 2] = color.b;
    this.size0[i] = size;
    this.size[i] = size;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.alpha[i] = 1;
    this.grav[i] = grav;
    this.drag[i] = drag;
  }

  update(dt: number) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) {
        if (this.size[i] !== 0) {
          this.size[i] = 0;
          this.alpha[i] = 0;
        }
        continue;
      }
      this.life[i] -= dt;
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      const d = Math.pow(this.drag[i], dt * 60);
      this.vel[i * 3] *= d;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * d + this.grav[i] * dt;
      this.vel[i * 3 + 2] *= d;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.alpha[i] = Math.min(1, k * 2);
      this.size[i] = this.fadeSize ? this.size0[i] * (0.3 + 0.7 * k) : this.size0[i] * (1.4 - 0.4 * k);
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.pcolor as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.size as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.alpha as THREE.BufferAttribute).needsUpdate = true;
  }
}

interface Ring {
  mesh: THREE.Mesh;
  t: number;
  dur: number;
  size: number;
  active: boolean;
}

const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _c = new THREE.Color();

export class VFXManager {
  readonly group = new THREE.Group();
  private sparks: ParticlePool;
  private smoke: ParticlePool;
  private rings: Ring[] = [];
  private density = 1;
  private smokeAcc = 0;

  constructor() {
    this.sparks = new ParticlePool(700, 0, true, true);
    this.smoke = new ParticlePool(260, 1, false, false);
    this.group.add(this.smoke.points, this.sparks.points);
    const geo = new THREE.RingGeometry(0.92, 1, 64);
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      mesh.renderOrder = 9;
      this.group.add(mesh);
      this.rings.push({ mesh, t: 0, dur: 1, size: 1, active: false });
    }
  }

  setDensity(d: number) {
    this.density = d;
  }

  setPointScale(viewHeightPx: number, fovDeg: number) {
    const s = viewHeightPx / (2 * Math.tan((fovDeg * Math.PI) / 360));
    this.sparks.setScale(s);
    this.smoke.setScale(s);
  }

  /** Expanding cartoon shockwave ring, billboarded towards the camera in update(). */
  shockwave(pos: THREE.Vector3, color: THREE.ColorRepresentation, size: number, dur = 0.6) {
    const r = this.rings.find((x) => !x.active) || this.rings[0];
    r.active = true;
    r.t = 0;
    r.dur = dur;
    r.size = size;
    r.mesh.position.copy(pos);
    (r.mesh.material as THREE.MeshBasicMaterial).color.set(color);
    r.mesh.visible = true;
  }

  burst(pos: THREE.Vector3, count: number, color: THREE.ColorRepresentation, speed: number, size = 0.22, life = 0.7, dir?: THREE.Vector3) {
    const n = Math.max(1, Math.round(count * this.density));
    for (let i = 0; i < n; i++) {
      _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
      if (dir) _v.lerp(dir, 0.55).normalize();
      _v.multiplyScalar(speed * rand(0.4, 1.1));
      _c.set(color);
      _c.offsetHSL(rand(-0.04, 0.04), 0, rand(-0.05, 0.15));
      this.sparks.emit(pos, _v, _c, size * rand(0.7, 1.3), life * rand(0.7, 1.2), -1.2, 0.97);
    }
  }

  /** Click feedback: sparks + ring. `dir` is the outward direction (towards camera). */
  clickBurst(pos: THREE.Vector3, dir: THREE.Vector3, power: number, color: THREE.ColorRepresentation, scale = 1) {
    this.burst(pos, 8 + Math.min(14, power * 2), color, 3.2 * scale, 0.2 * scale, 0.65, dir);
    this.burst(pos, 3, 0xffffff, 4.5 * scale, 0.14 * scale, 0.4, dir);
    this.shockwave(pos, color, 1.7 * scale, 0.45);
  }

  bubbles(center: THREE.Vector3, radius: number, heat01: number, dt: number) {
    // cartoon smoke/bubbles rising off an overheating core
    this.smokeAcc += dt * (6 + heat01 * 28) * this.density;
    while (this.smokeAcc > 1) {
      this.smokeAcc -= 1;
      _v.set(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).normalize().multiplyScalar(radius * 0.95);
      _v2.copy(_v).normalize().multiplyScalar(rand(0.2, 0.6));
      _v2.y += rand(0.7, 1.6);
      _c.setHSL(rand(0.0, 0.07), 0.9, rand(0.45, 0.65));
      this.smoke.emit(_v.add(center), _v2, _c, rand(0.35, 0.8) * (0.6 + radius * 0.5), rand(1.0, 1.8), 0.3, 0.99);
    }
  }

  explosion(pos: THREE.Vector3, scale: number, colors: THREE.ColorRepresentation[]) {
    for (let i = 0; i < 220; i++) {
      if (i / 220 > this.density) break;
      _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(2, 16) * scale);
      _c.set(colors[i % colors.length]);
      _c.offsetHSL(0, 0, rand(-0.05, 0.12));
      this.sparks.emit(pos, _v, _c, rand(0.25, 0.7) * scale, rand(0.9, 2.2), 0, 0.985);
    }
    for (let i = 0; i < 40; i++) {
      _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(1, 6) * scale);
      _c.set(colors[i % colors.length]);
      this.smoke.emit(pos, _v, _c, rand(0.8, 2.2) * scale, rand(1.2, 2.4), 0, 0.97);
    }
    this.shockwave(pos, colors[0], 14 * scale, 1.2);
    this.shockwave(pos, colors[1 % colors.length], 22 * scale, 1.8);
    this.shockwave(pos, 0xffffff, 8 * scale, 0.7);
  }

  implode(pos: THREE.Vector3, scale: number, color: THREE.ColorRepresentation, dt: number, strength: number) {
    // inward streaming sparks used while charging a supernova / crunch
    const n = Math.round(strength * 120 * dt * this.density);
    for (let i = 0; i < n; i++) {
      _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
      _v2.copy(_v).multiplyScalar(-rand(5, 12) * scale);
      _v.multiplyScalar(rand(3, 6) * scale).add(pos);
      _c.set(color);
      this.sparks.emit(_v, _v2, _c, 0.2 * scale, 0.45, 0, 1);
    }
  }

  update(dt: number, camera: THREE.Camera) {
    this.sparks.update(dt);
    this.smoke.update(dt);
    for (const r of this.rings) {
      if (!r.active) continue;
      r.t += dt;
      const k = r.t / r.dur;
      if (k >= 1) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const e = 1 - Math.pow(1 - k, 3);
      r.mesh.scale.setScalar(Math.max(0.01, r.size * e));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
      r.mesh.quaternion.copy(camera.quaternion);
    }
  }
}
