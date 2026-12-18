import * as THREE from 'three';
import { puffTexture, dotTexture, glowSprite, gauss, rand, easeOutBack } from './Toon';

interface Decor {
  root: THREE.Group;
  amount: number;
  visibleIn: (era: number) => boolean;
  anim: (dt: number, t: number, a: number, camera: THREE.Camera) => void;
}

function makeNebula(): Decor {
  const root = new THREE.Group();
  const cols = [0x8a4bff, 0xc58bff, 0xffc247, 0xff7ac8, 0xffd86b, 0x6a4dff];
  const sprites: { s: THREE.Sprite; base: number; ph: number; size: number }[] = [];
  for (let i = 0; i < 20; i++) {
    const m = new THREE.SpriteMaterial({
      map: puffTexture(),
      color: cols[i % cols.length],
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      rotation: rand(0, 6.28),
    });
    const s = new THREE.Sprite(m);
    const a = rand(0, Math.PI * 2);
    const r = rand(2.2, 6.2);
    s.position.set(Math.cos(a) * r, rand(-1.6, 1.6), Math.sin(a) * r);
    const size = rand(3.5, 7);
    s.scale.setScalar(size);
    root.add(s);
    sprites.push({ s, base: rand(0.35, 0.6), ph: rand(0, 6), size });
  }
  const glow = glowSprite(0xffb347, 10, 0.35);
  root.add(glow);
  return {
    root,
    amount: 0,
    visibleIn: (e) => e === 1,
    anim(dt, t, a) {
      root.rotation.y += dt * 0.06;
      for (const p of sprites) {
        (p.s.material as THREE.SpriteMaterial).opacity = p.base * a * (0.8 + 0.2 * Math.sin(t * 0.7 + p.ph));
        p.s.scale.setScalar(p.size * (1 + 0.05 * Math.sin(t * 0.5 + p.ph)));
      }
    },
  };
}

function makeGalaxy(): Decor {
  const root = new THREE.Group();
  const N = 3200;
  const R = 22;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const c1 = new THREE.Color(0xfff0c0);
  const c2 = new THREE.Color(0xffa05a);
  const c3 = new THREE.Color(0x7aa8ff);
  const c4 = new THREE.Color(0xc48cff);
  const c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const arm = i % 3;
    const f = Math.pow(Math.random(), 0.65);
    const r = f * R + 1;
    const ang = f * 5.2 + (arm * Math.PI * 2) / 3 + gauss() * (0.45 - f * 0.2);
    pos[i * 3] = Math.cos(ang) * r;
    pos[i * 3 + 1] = gauss() * 1.2 * (1 - f * 0.6);
    pos[i * 3 + 2] = Math.sin(ang) * r;
    if (f < 0.25) c.copy(c1).lerp(c2, f / 0.25);
    else if (f < 0.65) c.copy(c2).lerp(c3, (f - 0.25) / 0.4);
    else c.copy(c3).lerp(c4, (f - 0.65) / 0.35);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.42,
    map: dotTexture(),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  root.add(pts);
  root.add(glowSprite(0xffc870, 13, 0.55));
  root.rotation.x = 0.35;
  return {
    root,
    amount: 0,
    visibleIn: (e) => e === 3,
    anim(dt, _t, a) {
      pts.rotation.y += dt * 0.07;
      mat.opacity = a;
    },
  };
}

function makeBlackHole(): Decor {
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.rotation.x = 0.42;
  root.add(tilt);
  const ringDefs = [
    { r: 2.3, tube: 0.16, color: 0xfff1b8, speed: 1.6 },
    { r: 3.0, tube: 0.22, color: 0xffa23d, speed: 1.1 },
    { r: 3.8, tube: 0.18, color: 0xff5e8a, speed: 0.75 },
    { r: 4.6, tube: 0.12, color: 0x8a5bff, speed: 0.5 },
  ];
  const rings: { m: THREE.Mesh; speed: number }[] = [];
  for (const d of ringDefs) {
    const m = new THREE.Mesh(
      new THREE.TorusGeometry(d.r, d.tube, 8, 72),
      new THREE.MeshBasicMaterial({ color: d.color, transparent: true, opacity: 0.95 }),
    );
    m.rotation.x = Math.PI / 2;
    m.scale.z = 0.35;
    tilt.add(m);
    rings.push({ m, speed: d.speed });
  }
  // glittering disk particles
  const disks: THREE.Points[] = [];
  const dmat = new THREE.PointsMaterial({
    size: 0.2,
    map: dotTexture(),
    color: 0xffe6b0,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (let k = 0; k < 3; k++) {
    const n = 220;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = rand(2 + k * 0.9, 3 + k * 1.2 + 1.2);
      const a = rand(0, 6.28);
      p[i * 3] = Math.cos(a) * r;
      p[i * 3 + 1] = gauss() * 0.08;
      p[i * 3 + 2] = Math.sin(a) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const pts = new THREE.Points(g, dmat);
    tilt.add(pts);
    disks.push(pts);
  }
  const photon = new THREE.Mesh(
    new THREE.TorusGeometry(1.55, 0.05, 8, 64),
    new THREE.MeshBasicMaterial({ color: 0xffd8a0 }),
  );
  root.add(photon);
  const glow = glowSprite(0xff8a3d, 12, 0.5);
  root.add(glow);
  return {
    root,
    amount: 0,
    visibleIn: (e) => e === 4,
    anim(dt, t, a, camera) {
      rings.forEach((r, i) => {
        r.m.rotation.z += dt * r.speed;
        r.m.scale.x = r.m.scale.y = 1 + 0.015 * Math.sin(t * 2 + i);
      });
      disks.forEach((d, i) => (d.rotation.y += dt * (1.4 - i * 0.35)));
      photon.quaternion.copy(camera.quaternion);
      glow.scale.setScalar(12 * (1 + 0.05 * Math.sin(t * 1.5)) * Math.max(0.01, a));
    },
  };
}

function makeWeb(): Decor {
  const root = new THREE.Group();
  const nodes: { g: THREE.Group; base: THREE.Vector3; ph: number; spin: THREE.Points }[] = [];
  const NODE_COUNT = 15;
  const colors = [0x6ef0ff, 0xff8ad8, 0xffe066, 0xa98bff];
  for (let i = 0; i < NODE_COUNT; i++) {
    const g = new THREE.Group();
    const dir = new THREE.Vector3(gauss(), gauss() * 0.7, gauss()).normalize().multiplyScalar(rand(6, 20));
    g.position.copy(dir);
    const col = colors[i % colors.length];
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    g.add(core);
    g.add(glowSprite(col, 4.6, 0.9));
    const n = 90;
    const p = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      const f = Math.pow(Math.random(), 0.7);
      const ang = f * 5 + (k % 2) * Math.PI + gauss() * 0.2;
      p[k * 3] = Math.cos(ang) * f * 2.2;
      p[k * 3 + 1] = gauss() * 0.1;
      p[k * 3 + 2] = Math.sin(ang) * f * 2.2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const spin = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.22,
        map: dotTexture(),
        color: col,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    spin.rotation.set(rand(0, 3), 0, rand(0, 3));
    g.add(spin);
    root.add(g);
    nodes.push({ g, base: dir.clone(), ph: rand(0, 6), spin });
  }
  // connect each node to its two nearest neighbours
  const edges: [number, number][] = [];
  const seen = new Set<string>();
  nodes.forEach((n, i) => {
    nodes
      .map((m, j) => ({ j, d: n.base.distanceTo(m.base) }))
      .filter((x) => x.j !== i)
      .sort((a, b) => a.d - b.d)
      .slice(0, 2)
      .forEach(({ j }) => {
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (!seen.has(key)) {
          seen.add(key);
          edges.push([i, j]);
        }
      });
  });
  // core links
  [0, 4, 8, 12].forEach((i) => edges.push([-1, i]));
  const lp = new Float32Array(edges.length * 6);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(lp, 3).setUsage(THREE.DynamicDrawUsage));
  const lineMat = new THREE.LineBasicMaterial({
    color: 0x8fe8ff,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  root.add(new THREE.LineSegments(lineGeo, lineMat));
  // pulses travelling along edges
  const pulses: { s: THREE.Sprite; e: number; k: number; sp: number }[] = [];
  for (let i = 0; i < 26; i++) {
    const s = glowSprite(i % 2 ? 0xffffff : 0xff9de6, 1.0, 1);
    root.add(s);
    pulses.push({ s, e: Math.floor(Math.random() * edges.length), k: Math.random(), sp: rand(0.12, 0.3) });
  }
  const zero = new THREE.Vector3();
  const pa = new THREE.Vector3();
  const pb = new THREE.Vector3();
  return {
    root,
    amount: 0,
    visibleIn: (e) => e === 5,
    anim(dt, t, a) {
      nodes.forEach((n) => {
        n.g.position.copy(n.base);
        n.g.position.y += Math.sin(t * 0.6 + n.ph) * 0.4;
        n.spin.rotation.y += dt * 0.6;
      });
      edges.forEach(([i, j], e) => {
        const A = i < 0 ? zero : nodes[i].g.position;
        const B = nodes[j].g.position;
        lp[e * 6] = A.x;
        lp[e * 6 + 1] = A.y;
        lp[e * 6 + 2] = A.z;
        lp[e * 6 + 3] = B.x;
        lp[e * 6 + 4] = B.y;
        lp[e * 6 + 5] = B.z;
      });
      (lineGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      lineMat.opacity = 0.5 * a * (0.8 + 0.2 * Math.sin(t * 2));
      for (const p of pulses) {
        p.k += dt * p.sp;
        if (p.k > 1) {
          p.k = 0;
          p.e = Math.floor(Math.random() * edges.length);
        }
        const [i, j] = edges[p.e];
        pa.copy(i < 0 ? zero : nodes[i].g.position);
        pb.copy(nodes[j].g.position);
        p.s.position.copy(pa.lerp(pb, p.k));
        p.s.scale.setScalar(0.9 * Math.sin(p.k * Math.PI) + 0.1);
      }
      root.rotation.y += dt * 0.025;
    },
  };
}

export class EraDecor {
  readonly group = new THREE.Group();
  private items: Decor[] = [makeNebula(), makeGalaxy(), makeBlackHole(), makeWeb()];

  constructor() {
    this.items.forEach((d) => {
      d.root.visible = false;
      this.group.add(d.root);
    });
  }

  update(dt: number, t: number, era: number, camera: THREE.Camera) {
    for (const d of this.items) {
      const target = d.visibleIn(era) ? 1 : 0;
      d.amount += (target - d.amount) * (1 - Math.exp(-dt * 1.6));
      if (Math.abs(target - d.amount) < 0.002) d.amount = target;
      if (d.amount <= 0.001) {
        d.root.visible = false;
        continue;
      }
      d.root.visible = true;
      const s = Math.max(0.001, easeOutBack(Math.min(1, d.amount)));
      d.root.scale.setScalar(s);
      d.anim(dt, t, d.amount, camera);
    }
  }
}
