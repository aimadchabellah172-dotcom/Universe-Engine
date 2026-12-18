import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CoreObject } from './CoreObject';
import { OrbitObjects, Orbs, Comets } from './OrbitObjects';
import { VFXManager } from './VFXManager';
import { dotTexture, setOutlines, rand } from './Toon';
import { ERAS } from '../core/Eras';

export type Quality = 'low' | 'med' | 'high';

export interface SceneView {
  era: number;
  owned: Record<string, number>;
  heat: number;
  combo: number;
}

export interface SceneFx {
  charge: number; // 0..1 supernova charge-up
  collapse: number; // 0..1 big crunch collapse
  paused: boolean;
  demo: boolean;
}

export type Pick = { type: 'core' } | { type: 'orb'; index: number } | { type: 'comet' } | null;

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

export class SceneManager {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1200);
  readonly controls: OrbitControls;
  readonly world = new THREE.Group();
  readonly core = new CoreObject();
  readonly orbits = new OrbitObjects();
  readonly orbs = new Orbs();
  readonly comets = new Comets();
  readonly vfx = new VFXManager();

  private container: HTMLElement;
  private stars: THREE.Group;
  private starMats: THREE.PointsMaterial[] = [];
  private w = 1;
  private h = 1;
  private insets = { l: 0, r: 0, t: 0, b: 0 };
  private quality: Quality = 'high';
  private perfScale = 1;
  private perfAcc = 0;
  private perfFrames = 0;
  private camTarget = 9;
  private autoZoom = 0;
  private trauma = 0;
  private t = 0;
  private lastEra = -1;
  shakeEnabled = true;

  constructor(container: HTMLElement) {
    this.container = container;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    const cv = this.renderer.domElement;
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;touch-action:none;outline:none;display:block';
    container.appendChild(cv);

    // cool ambient + warm core light (core owns the point light)
    this.scene.add(new THREE.HemisphereLight(0x9bb8ff, 0x5a2a8a, 1.7));
    this.scene.add(this.world);
    this.world.add(this.core.root, this.orbits.group, this.orbs.group, this.comets.group, this.vfx.group);

    this.stars = this.makeStars();
    this.scene.add(this.stars);

    this.camera.position.set(0, 0.35, 1).setLength(9);
    this.controls = new OrbitControls(this.camera, cv);
    this.controls.enablePan = false;
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.rotateSpeed = 0.55;
    this.controls.zoomSpeed = 0.7;
    this.controls.minPolarAngle = 0.35;
    this.controls.maxPolarAngle = Math.PI - 0.5;
    this.controls.autoRotateSpeed = 0.7;

    this.setQuality('high');
    this.resize();
  }

  private makeStars() {
    const g = new THREE.Group();
    const palette = [0xffffff, 0xcfd8ff, 0xffe8c4, 0xe3c8ff, 0xb8f0ff];
    const layers = [
      { n: 650, size: 2.2 },
      { n: 120, size: 4.6 },
    ];
    for (const L of layers) {
      const pos = new Float32Array(L.n * 3);
      const col = new Float32Array(L.n * 3);
      const c = new THREE.Color();
      for (let i = 0; i < L.n; i++) {
        _v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(380, 520));
        pos.set([_v.x, _v.y, _v.z], i * 3);
        c.set(palette[i % palette.length]).multiplyScalar(rand(0.5, 1));
        col.set([c.r, c.g, c.b], i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = new THREE.PointsMaterial({
        size: L.size,
        sizeAttenuation: false,
        map: dotTexture(),
        vertexColors: true,
        transparent: true,
        depthWrite: false,
      });
      this.starMats.push(mat);
      g.add(new THREE.Points(geo, mat));
    }
    return g;
  }

  // ---------- configuration ----------
  setQuality(q: Quality) {
    this.quality = q;
    setOutlines(q !== 'low');
    this.vfx.setDensity(q === 'low' ? 0.45 : q === 'med' ? 0.8 : 1);
    this.orbits.setLineSegments(q === 'low' ? 56 : 96);
    this.perfScale = 1;
    this.applyPixelRatio();
  }

  private applyPixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    const cap = this.quality === 'low' ? 1 : this.quality === 'med' ? 1.5 : 2;
    const pr = Math.max(0.6, Math.min(dpr, cap) * this.perfScale);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(this.w, this.h, false);
    this.vfx.setPointScale(this.h * pr, this.camera.fov);
  }

  setInsets(l: number, r: number, t: number, b: number) {
    this.insets = { l, r, t, b };
    this.applyViewOffset();
  }

  private applyViewOffset() {
    const { l, r, t, b } = this.insets;
    this.camera.setViewOffset(this.w, this.h, (r - l) / 2, (b - t) / 2, this.w, this.h);
  }

  resize() {
    const rect = this.container.getBoundingClientRect();
    this.w = Math.max(1, rect.width);
    this.h = Math.max(1, rect.height);
    this.camera.aspect = this.w / this.h;
    this.applyViewOffset();
    this.camera.updateProjectionMatrix();
    this.applyPixelRatio();
  }

  // ---------- feedback ----------
  addShake(a: number) {
    if (!this.shakeEnabled) return;
    this.trauma = Math.min(1, this.trauma + a);
  }

  private dirToCamera(out: THREE.Vector3) {
    return out.copy(this.camera.position).normalize();
  }

  clickEffect(power: number, combo: number) {
    this.core.click(power);
    const dir = this.dirToCamera(new THREE.Vector3());
    dir.x += rand(-0.5, 0.5);
    dir.y += rand(-0.5, 0.5);
    dir.normalize();
    const pos = dir.clone().multiplyScalar(this.core.radius * 1.05);
    const s = Math.min(2.2, 0.8 + this.core.radius * 0.5);
    this.vfx.clickBurst(pos, dir, power, this.core.color, s);
    this.addShake(0.045 + Math.min(combo, 30) * 0.003);
  }

  popAt(pos: THREE.Vector3, color: THREE.ColorRepresentation, n = 10) {
    this.vfx.burst(pos, n, color, 3, 0.25, 0.7);
    this.vfx.shockwave(pos, color, 1.4, 0.4);
  }

  eraBurst(era: number) {
    const col = new THREE.Color(ERAS[era].color);
    this.vfx.shockwave(new THREE.Vector3(), col, this.camTarget * 0.6, 1.6);
    this.vfx.shockwave(new THREE.Vector3(), 0xffffff, this.camTarget * 0.35, 1.0);
    this.vfx.burst(new THREE.Vector3(), 60, col, 10, 0.4, 1.4);
    this.autoZoom = 4;
    this.addShake(0.35);
  }

  explode(kind: 'supernova' | 'crunch') {
    const cols = kind === 'supernova' ? [0xffe066, 0xff7a2e, 0xff4a6a, 0xffffff] : [0xc58bff, 0x6ef0ff, 0xffffff, 0xff8ad8];
    this.vfx.explosion(new THREE.Vector3(), 1.1 + this.camTarget * 0.03, cols);
    this.addShake(1);
    this.autoZoom = 4;
  }

  // ---------- picking ----------
  private toScreen(p: THREE.Vector3) {
    _w.copy(p).project(this.camera);
    return { x: (_w.x * 0.5 + 0.5) * this.w, y: (-_w.y * 0.5 + 0.5) * this.h, z: _w.z };
  }

  coreScreen() {
    this.core.root.getWorldPosition(_v);
    return this.toScreen(_v);
  }

  worldToScreen(p: THREE.Vector3) {
    return this.toScreen(p);
  }

  /** Coordinates are relative to the canvas top-left in CSS pixels. */
  pick(x: number, y: number): Pick {
    const touchBoost = window.matchMedia?.('(pointer:coarse)').matches ? 1.35 : 1;
    // comet first (rare + time limited)
    if (this.comets.active) {
      const hp = this.comets.headWorld(_v);
      if (hp) {
        const s = this.toScreen(hp);
        if (Math.hypot(s.x - x, s.y - y) < 58 * touchBoost) return { type: 'comet' };
      }
    }
    let best = -1;
    let bestD = 48 * touchBoost;
    this.orbs.items.forEach((o, i) => {
      o.obj.getWorldPosition(_v);
      const s = this.toScreen(_v);
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best >= 0) return { type: 'orb', index: best };

    const cs = this.coreScreen();
    const dist = this.camera.position.length();
    const pxPerUnit = this.h / 2 / (Math.tan((this.camera.fov * Math.PI) / 360) * dist);
    const hit = Math.max(64 * touchBoost, this.core.radius * pxPerUnit * 1.3);
    if (Math.hypot(cs.x - x, cs.y - y) < hit) return { type: 'core' };
    return null;
  }

  collectOrb(i: number): number {
    const o = this.orbs.items[i];
    if (!o) return 0;
    o.obj.getWorldPosition(_v);
    this.world.worldToLocal(_v);
    this.popAt(_v.clone(), 0xaaff7a, 12);
    const v = o.value;
    this.orbs.removeAt(i);
    return v;
  }

  collectAllOrbs(): { count: number; value: number } {
    let value = 0;
    let count = 0;
    for (let i = this.orbs.items.length - 1; i >= 0; i--) {
      value += this.collectOrb(i);
      count++;
    }
    return { count, value };
  }

  collectComet() {
    const hp = this.comets.headWorld(_v);
    if (hp) {
      this.world.worldToLocal(_v);
      this.popAt(_v.clone(), 0x7be3ff, 24);
    }
    this.comets.kill();
  }

  spawnOrb(value: number) {
    this.orbs.spawn(Math.max(4, this.camTarget * 0.2), value);
  }

  spawnComet() {
    this.comets.spawn(this.camera, this.camTarget);
  }

  get cometActive() {
    return !!this.comets.active;
  }

  // ---------- frame ----------
  update(rawDt: number, view: SceneView, fx: SceneFx) {
    const dt = Math.min(rawDt, 0.05);
    const sim = fx.paused ? 0 : dt;
    this.t += sim;

    // adaptive resolution to hold ~60fps on weaker devices
    this.perfAcc += rawDt;
    this.perfFrames++;
    if (this.perfAcc > 2) {
      const avg = this.perfAcc / this.perfFrames;
      if (avg > 0.024 && this.perfScale > 0.62) {
        this.perfScale = Math.max(0.6, this.perfScale - 0.15);
        this.applyPixelRatio();
      } else if (avg < 0.0185 && this.perfScale < 1) {
        this.perfScale = Math.min(1, this.perfScale + 0.05);
        this.applyPixelRatio();
      }
      this.perfAcc = 0;
      this.perfFrames = 0;
    }

    if (view.era !== this.lastEra) {
      this.lastEra = view.era;
      this.autoZoom = 4;
    }

    this.orbits.sync(view.owned);
    this.orbits.update(sim, this.t);
    this.orbs.update(sim, this.t);

    const aspect = this.w / this.h;
    const aspectFactor = aspect < 1 ? 1 + (1 - aspect) * 0.85 : 1;
    // main-menu showcase uses a closer camera so the core stays big
    const wanted = fx.demo
      ? 20 * aspectFactor
      : Math.max(ERAS[view.era].camera, this.orbits.lastMaxRadius * 2.7 + 3) * aspectFactor;
    if (Math.abs(wanted - this.camTarget) > 0.05) {
      this.camTarget = wanted;
      this.autoZoom = Math.max(this.autoZoom, 3.5);
    }
    this.comets.update(sim, Math.max(1, this.camTarget * 0.08));

    this.core.update(sim, this.t, view.era, view.heat, fx.charge, fx.collapse, this.camera, view.combo);
    if (view.heat > 75 && !fx.paused) this.vfx.bubbles(_v.set(0, 0, 0), this.core.radius, (view.heat - 75) / 25, sim);
    if (fx.charge > 0 && !fx.paused) this.vfx.implode(_v.set(0, 0, 0), 1 + this.camTarget * 0.03, this.core.color, sim, fx.charge);
    if (fx.collapse > 0 && !fx.paused) this.vfx.implode(_v.set(0, 0, 0), 1 + this.camTarget * 0.05, 0xc58bff, sim, fx.collapse * 1.5);
    this.vfx.update(sim, this.camera);

    // camera: smooth zoom with easing, user can still orbit/zoom within limits
    this.controls.minDistance = this.camTarget * 0.45;
    this.controls.maxDistance = this.camTarget * 1.7;
    this.controls.autoRotate = fx.demo;
    if (this.autoZoom > 0) {
      this.autoZoom -= rawDt;
      const d = this.camera.position.length();
      this.camera.position.setLength(d + (this.camTarget - d) * (1 - Math.exp(-rawDt * 2.4)));
    }
    this.controls.update();

    // screen shake (shakes the whole world, stars stay as parallax)
    this.trauma = Math.max(0, this.trauma - rawDt * 1.7);
    if (this.trauma > 0.001) {
      const m = this.trauma * this.trauma * this.camTarget * 0.045;
      this.world.position.set(rand(-m, m), rand(-m, m), rand(-m, m));
    } else {
      this.world.position.set(0, 0, 0);
    }

    // starfield twinkle
    this.stars.rotation.y += rawDt * 0.004;
    this.starMats[0].opacity = 0.75 + 0.25 * Math.sin(this.t * 1.3);
    this.starMats[1].opacity = 0.7 + 0.3 * Math.sin(this.t * 0.8 + 2);

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
