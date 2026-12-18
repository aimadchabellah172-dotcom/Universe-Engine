import * as THREE from 'three';

// ---- cel-shading helpers shared by every 3D object ----
let gradient: THREE.DataTexture | null = null;
export function gradientMap(): THREE.DataTexture {
  if (!gradient) {
    gradient = new THREE.DataTexture(new Uint8Array([80, 160, 255]), 3, 1, THREE.RedFormat);
    gradient.minFilter = THREE.NearestFilter;
    gradient.magFilter = THREE.NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
  }
  return gradient;
}

export function toon(
  color: number | string,
  opts: { emissive?: number | string; map?: THREE.Texture | null } = {},
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: gradientMap(),
    emissive: opts.emissive ?? 0x000000,
    map: opts.map ?? null,
  });
}

/** Low-poly faceted look: un-index the geometry and recompute normals per face. */
export function flatGeo<T extends THREE.BufferGeometry>(g: T): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g.clone();
  ng.computeVertexNormals();
  return ng;
}

let outlines: THREE.Mesh[] = [];
let outlinesOn = true;
export function addOutline(mesh: THREE.Mesh, thickness = 0.07, color = 0x1b1040): THREE.Mesh {
  const o = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }));
  o.scale.setScalar(1 + thickness);
  o.visible = outlinesOn;
  o.userData.outline = true;
  mesh.add(o);
  outlines.push(o);
  if (outlines.length > 400) outlines = outlines.filter((m) => m.parent);
  return o;
}
export function setOutlines(on: boolean) {
  outlinesOn = on;
  outlines = outlines.filter((m) => m.parent);
  outlines.forEach((o) => (o.visible = on));
}

export function canvasTex(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d')!, size);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let glowTex: THREE.CanvasTexture | null = null;
export function glowTexture() {
  return (glowTex ||= canvasTex(128, (c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.6, 'rgba(255,255,255,0.14)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  }));
}

let dotTex: THREE.CanvasTexture | null = null;
export function dotTexture() {
  return (dotTex ||= canvasTex(64, (c, s) => {
    const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, s, s);
  }));
}

let puffTex: THREE.CanvasTexture | null = null;
export function puffTexture() {
  return (puffTex ||= canvasTex(256, (c, s) => {
    // a few overlapping soft circles = cartoon cloud
    const blobs = [
      [0.5, 0.5, 0.34],
      [0.34, 0.56, 0.22],
      [0.66, 0.54, 0.24],
      [0.46, 0.34, 0.2],
      [0.58, 0.68, 0.18],
    ];
    for (const [x, y, r] of blobs) {
      const g = c.createRadialGradient(x * s, y * s, 0, x * s, y * s, r * s);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.7, 'rgba(255,255,255,0.45)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, s, s);
    }
  }));
}

export function bandTexture(colors: string[]): THREE.CanvasTexture {
  return canvasTex(128, (c, s) => {
    const h = s / colors.length;
    colors.forEach((col, i) => {
      c.fillStyle = col;
      c.fillRect(0, i * h, s, h + 1);
    });
  });
}

export function glowSprite(color: number | string, scale: number, opacity = 1): THREE.Sprite {
  const m = new THREE.SpriteMaterial({
    map: glowTexture(),
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(scale);
  return s;
}

export function rand(a: number, b: number) {
  return a + Math.random() * (b - a);
}
export function gauss() {
  return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
}
export const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
