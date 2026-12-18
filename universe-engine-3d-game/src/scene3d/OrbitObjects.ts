import * as THREE from 'three';
import { toon, addOutline, glowSprite, flatGeo, bandTexture, canvasTex, rand, easeOutBack } from './Toon';

// ------------------------------------------------------------------
// Orbiting bodies (hydrogen atoms → neutron stars)
// ------------------------------------------------------------------
interface Cfg {
  id: string;
  cap: number;
  rMin: number;
  rMax: number;
  line: number;
  make: (i: number) => { obj: THREE.Object3D; spin?: (dt: number, t: number) => void };
}

const ROCK_COLORS = [0xff8a5c, 0x6ec6a0, 0xd79bff, 0x5ca8ff, 0xffc15c, 0xff7aa8, 0x8be06f, 0x5ce0d8];
const GAS_BANDS = [
  ['#ffcf8a', '#f2a65a', '#ffe3b0', '#e58a4a', '#ffd9a0', '#f2a65a'],
  ['#b9a2ff', '#8f78e8', '#d8cbff', '#7b64d8', '#c7b6ff', '#8f78e8'],
  ['#8fe0ff', '#5ab8e8', '#c4f0ff', '#4aa0d8', '#a8e8ff', '#5ab8e8'],
  ['#ff9fb8', '#e8708f', '#ffc8d6', '#d85c80', '#ffb0c4', '#e8708f'],
];

function makeCfgs(): Cfg[] {
  return [
    {
      id: 'hydrogen',
      cap: 16,
      rMin: 2.1,
      rMax: 3.2,
      line: 0x7be3ff,
      make: () => {
        const g = new THREE.Group();
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), toon(0x7be3ff, { emissive: 0x2a8fb0 }));
        addOutline(m, 0.18);
        g.add(m);
        g.add(glowSprite(0x7be3ff, 0.9, 0.7));
        return { obj: g };
      },
    },
    {
      id: 'dust',
      cap: 10,
      rMin: 3.6,
      rMax: 5.0,
      line: 0xc4a8ff,
      make: () => {
        const g = new THREE.Group();
        const geo = flatGeo(new THREE.IcosahedronGeometry(1, 0));
        for (let i = 0; i < 5; i++) {
          const m = new THREE.Mesh(geo, toon(i % 2 ? 0xb9a2d8 : 0x8f7cc0, { emissive: 0x241a40 }));
          m.scale.setScalar(rand(0.09, 0.2));
          m.position.set(rand(-0.3, 0.3), rand(-0.15, 0.15), rand(-0.3, 0.3));
          m.rotation.set(rand(0, 3), rand(0, 3), 0);
          g.add(m);
        }
        return {
          obj: g,
          spin: (dt) => {
            g.rotation.y += dt * 0.8;
            g.rotation.x += dt * 0.3;
          },
        };
      },
    },
    {
      id: 'rocky',
      cap: 8,
      rMin: 5.6,
      rMax: 9.6,
      line: 0x8fe6c4,
      make: (i) => {
        const g = new THREE.Group();
        const m = new THREE.Mesh(
          flatGeo(new THREE.IcosahedronGeometry(1, 1)),
          toon(ROCK_COLORS[i % ROCK_COLORS.length], { emissive: 0x1a0f2e }),
        );
        m.scale.setScalar(0.38 + (i % 3) * 0.06);
        addOutline(m, 0.08);
        g.add(m);
        if (i % 3 === 0) {
          const moon = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), toon(0xe8e0ff, { emissive: 0x2a2440 }));
          g.add(moon);
          return {
            obj: g,
            spin: (dt, t) => {
              m.rotation.y += dt * 0.9;
              moon.position.set(Math.cos(t * 2.6 + i) * 0.7, 0.1, Math.sin(t * 2.6 + i) * 0.7);
            },
          };
        }
        return { obj: g, spin: (dt) => (m.rotation.y += dt * 0.9) };
      },
    },
    {
      id: 'gas',
      cap: 6,
      rMin: 10.4,
      rMax: 14,
      line: 0xffc27a,
      make: (i) => {
        const g = new THREE.Group();
        const bands = GAS_BANDS[i % GAS_BANDS.length];
        const tex = bandTexture(bands);
        const planet = new THREE.Mesh(new THREE.SphereGeometry(0.85, 24, 18), toon(0xffffff, { map: tex }));
        addOutline(planet, 0.06);
        g.add(planet);
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(1.2, 1.8, 48),
          new THREE.MeshBasicMaterial({ color: bands[2], side: THREE.DoubleSide, transparent: true, opacity: 0.85 }),
        );
        ring.rotation.x = Math.PI / 2 + 0.35;
        ring.rotation.y = 0.2;
        g.add(ring);
        const ring2 = new THREE.Mesh(
          new THREE.RingGeometry(1.9, 2.1, 48),
          new THREE.MeshBasicMaterial({ color: bands[0], side: THREE.DoubleSide, transparent: true, opacity: 0.6 }),
        );
        ring2.rotation.copy(ring.rotation);
        g.add(ring2);
        return { obj: g, spin: (dt) => (planet.rotation.y += dt * 0.5) };
      },
    },
    {
      id: 'dwarf',
      cap: 5,
      rMin: 15.6,
      rMax: 19,
      line: 0xff9a6a,
      make: (i) => {
        const g = new THREE.Group();
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.7, 20, 16), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xff7a4a : 0xffa24a }));
        addOutline(m, 0.1, 0x4a1030);
        g.add(m);
        const glow = glowSprite(0xff8a4a, 3.6, 0.9);
        g.add(glow);
        return {
          obj: g,
          spin: (_dt, t) => {
            const s = 1 + 0.06 * Math.sin(t * 3 + i);
            m.scale.setScalar(s);
            glow.scale.setScalar(3.6 * s);
          },
        };
      },
    },
    {
      id: 'neutron',
      cap: 5,
      rMin: 20.6,
      rMax: 24,
      line: 0x8fd0ff,
      make: () => {
        const g = new THREE.Group();
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), new THREE.MeshBasicMaterial({ color: 0xe6f6ff }));
        addOutline(m, 0.12, 0x10306a);
        g.add(m);
        g.add(glowSprite(0x66aaff, 3.4, 0.95));
        const beams = new THREE.Group();
        const bm = new THREE.MeshBasicMaterial({
          color: 0x9fd8ff,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 5.5, 6), bm);
        beams.add(beam);
        beams.rotation.z = 0.7;
        g.add(beams);
        return {
          obj: g,
          spin: (dt) => {
            beams.rotation.y += dt * 4;
            beams.rotation.x += dt * 1.5;
          },
        };
      },
    },
  ];
}

interface Body {
  pivot: THREE.Group;
  obj: THREE.Object3D;
  line: THREE.LineLoop;
  a: number;
  b: number;
  c: number;
  theta: number;
  speed: number;
  born: number;
  spin?: (dt: number, t: number) => void;
}

const _p = new THREE.Vector3();

export class OrbitObjects {
  readonly group = new THREE.Group();
  private cfgs = makeCfgs();
  private bodies: Record<string, Body[]> = {};
  private lineSegs = 96;
  lastMaxRadius = 3;
  /** called when a body is created, for pop VFX */
  onSpawn?: (worldPos: THREE.Vector3, id: string) => void;

  constructor() {
    this.cfgs.forEach((c) => (this.bodies[c.id] = []));
  }

  private radiusFor(c: Cfg, i: number) {
    return c.rMin + (c.rMax - c.rMin) * (c.cap <= 1 ? 0 : i / (c.cap - 1));
  }

  private add(c: Cfg, i: number) {
    const a = this.radiusFor(c, i);
    const ecc = 0.04 + (i % 4) * 0.025;
    const b = a * (1 - ecc);
    const cc = Math.sqrt(a * a - b * b);
    const pivot = new THREE.Group();
    pivot.rotation.set(rand(-0.28, 0.28) + (c.id === 'gas' ? 0.1 : 0), rand(0, 6.28), rand(-0.1, 0.1));
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k < this.lineSegs; k++) {
      const th = (k / this.lineSegs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(th) * a - cc, 0, Math.sin(th) * b));
    }
    const line = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: c.line, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    pivot.add(line);
    const made = c.make(i);
    pivot.add(made.obj);
    this.group.add(pivot);
    const theta = Math.random() * Math.PI * 2;
    const body: Body = {
      pivot,
      obj: made.obj,
      line,
      a,
      b,
      c: cc,
      theta,
      speed: 2.3 / Math.pow(a, 1.3),
      born: 0,
      spin: made.spin,
    };
    made.obj.scale.setScalar(0.001);
    this.bodies[c.id].push(body);
  }

  private remove(c: Cfg) {
    const body = this.bodies[c.id].pop();
    if (!body) return;
    this.group.remove(body.pivot);
    body.line.geometry.dispose();
  }

  setLineSegments(n: number) {
    this.lineSegs = n;
  }

  sync(owned: Record<string, number>) {
    let maxR = 3;
    for (const c of this.cfgs) {
      const want = Math.min(c.cap, Math.floor(owned[c.id] || 0));
      const list = this.bodies[c.id];
      while (list.length < want) this.add(c, list.length);
      while (list.length > want) this.remove(c);
      if (list.length > 0) maxR = Math.max(maxR, this.radiusFor(c, list.length - 1) + 1);
    }
    this.lastMaxRadius = maxR;
  }

  update(dt: number, t: number) {
    for (const c of this.cfgs) {
      for (const b of this.bodies[c.id]) {
        b.theta += b.speed * dt;
        b.obj.position.set(Math.cos(b.theta) * b.a - b.c, 0, Math.sin(b.theta) * b.b);
        if (b.born < 1) {
          const fresh = b.born === 0;
          b.born = Math.min(1, b.born + dt * 2.2);
          b.obj.scale.setScalar(Math.max(0.001, easeOutBack(b.born)));
          if (fresh && this.onSpawn) {
            b.obj.getWorldPosition(_p);
            this.onSpawn(_p, c.id);
          }
        }
        b.spin?.(dt, t);
      }
    }
  }
}

// ------------------------------------------------------------------
// Floating charge orbs
// ------------------------------------------------------------------
interface Orb {
  obj: THREE.Group;
  base: THREE.Vector3;
  ph: number;
  life: number;
  born: number;
  value: number;
}

export class Orbs {
  readonly group = new THREE.Group();
  items: Orb[] = [];
  private geo = new THREE.OctahedronGeometry(0.3, 0);

  spawn(spread: number, value: number) {
    if (this.items.length >= 6) return;
    const obj = new THREE.Group();
    const m = new THREE.Mesh(this.geo, toon(0xffe04a, { emissive: 0x8a6a00 }));
    addOutline(m, 0.15);
    m.scale.setScalar(Math.max(0.5, spread * 0.09));
    obj.add(m);
    obj.add(glowSprite(0xaaff7a, Math.max(2.2, spread * 0.5), 0.9));
    const a = rand(0, Math.PI * 2);
    const r = rand(spread * 0.35, spread);
    const base = new THREE.Vector3(Math.cos(a) * r, rand(-spread * 0.4, spread * 0.4), Math.sin(a) * r);
    obj.position.copy(base);
    obj.scale.setScalar(0.001);
    this.group.add(obj);
    this.items.push({ obj, base, ph: rand(0, 6), life: 14, born: 0, value });
  }

  update(dt: number, t: number) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const o = this.items[i];
      o.life -= dt;
      o.born = Math.min(1, o.born + dt * 2);
      const fade = Math.min(1, o.life / 1.5);
      o.obj.scale.setScalar(Math.max(0.001, easeOutBack(o.born) * fade));
      o.obj.position.copy(o.base);
      o.obj.position.y += Math.sin(t * 1.6 + o.ph) * 0.4;
      o.obj.children[0].rotation.y += dt * 2;
      if (o.life <= 0) this.removeAt(i);
    }
  }

  removeAt(i: number) {
    const o = this.items[i];
    this.group.remove(o.obj);
    this.items.splice(i, 1);
  }
}

// ------------------------------------------------------------------
// Comets
// ------------------------------------------------------------------
let starTex: THREE.CanvasTexture | null = null;
function starTexture() {
  return (starTex ||= canvasTex(64, (c, s) => {
    c.fillStyle = '#fff';
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? s * 0.14 : s * 0.48;
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
      c.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
  }));
}

export interface CometInfo {
  head: THREE.Group;
  p0: THREE.Vector3;
  p1: THREE.Vector3;
  p2: THREE.Vector3;
  t: number;
  dur: number;
}

const TRAIL = 56;

export class Comets {
  readonly group = new THREE.Group();
  active: CometInfo | null = null;
  private trail: THREE.Points;
  private tpos = new Float32Array(TRAIL * 3);
  private tcol = new Float32Array(TRAIL * 3);

  constructor() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.tpos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.tcol, 3).setUsage(THREE.DynamicDrawUsage));
    this.trail = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.9,
        map: starTexture(),
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.trail.frustumCulled = false;
    this.trail.visible = false;
    this.group.add(this.trail);
  }

  private bez(c: CometInfo, t: number, out: THREE.Vector3) {
    const u = 1 - t;
    return out
      .copy(c.p0)
      .multiplyScalar(u * u)
      .addScaledVector(c.p1, 2 * u * t)
      .addScaledVector(c.p2, t * t);
  }

  spawn(camera: THREE.Camera, dist: number) {
    if (this.active) return;
    camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const fwd = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2).negate();
    const dir = Math.random() < 0.5 ? 1 : -1;
    const w = dist * 0.62;
    const p0 = right.clone().multiplyScalar(-dir * w).addScaledVector(up, rand(-0.3, 0.3) * dist * 0.5);
    const p2 = right.clone().multiplyScalar(dir * w).addScaledVector(up, rand(-0.3, 0.3) * dist * 0.5);
    const p1 = up.clone().multiplyScalar((Math.random() < 0.5 ? 1 : -1) * dist * rand(0.35, 0.6)).addScaledVector(fwd, rand(-0.1, 0.1) * dist);
    const head = new THREE.Group();
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), toon(0xe8fbff, { emissive: 0x6ad8ff }));
    addOutline(m, 0.12);
    head.add(m);
    head.add(glowSprite(0x7be3ff, 4.2, 1));
    head.scale.setScalar(Math.max(1, dist * 0.06));
    this.group.add(head);
    this.active = { head, p0, p1, p2, t: 0, dur: 9 };
    this.trail.visible = true;
  }

  headWorld(out: THREE.Vector3): THREE.Vector3 | null {
    if (!this.active) return null;
    return this.active.head.getWorldPosition(out);
  }

  kill() {
    if (!this.active) return;
    this.group.remove(this.active.head);
    this.active = null;
    this.trail.visible = false;
  }

  update(dt: number, scale: number) {
    const c = this.active;
    if (!c) return;
    c.t += dt / c.dur;
    if (c.t >= 1) {
      this.kill();
      return;
    }
    this.bez(c, c.t, c.head.position);
    c.head.children[0].rotation.y += dt * 3;
    const tmp = new THREE.Vector3();
    for (let i = 0; i < TRAIL; i++) {
      const tt = Math.max(0, c.t - i * 0.0042 * (1 + i * 0.02));
      this.bez(c, tt, tmp);
      // small sparkle scatter
      tmp.x += (Math.random() - 0.5) * 0.04 * i * scale * 0.2;
      tmp.y += (Math.random() - 0.5) * 0.04 * i * scale * 0.2;
      this.tpos[i * 3] = tmp.x;
      this.tpos[i * 3 + 1] = tmp.y;
      this.tpos[i * 3 + 2] = tmp.z;
      const k = Math.pow(1 - i / TRAIL, 1.6);
      this.tcol[i * 3] = 0.6 * k + 0.4 * k * k;
      this.tcol[i * 3 + 1] = 0.9 * k;
      this.tcol[i * 3 + 2] = 1.0 * k;
    }
    (this.trail.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.trail.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    (this.trail.material as THREE.PointsMaterial).size = 0.9 * scale;
  }
}
