import * as THREE from 'three';
import { toon, addOutline, glowSprite } from './Toon';
import { EraDecor } from './EraDecor';

const BASE_RADIUS = [0.55, 0.8, 1.3, 0.9, 1.3, 0.6];
const BASE_COLOR = [0xffe36e, 0xffc94a, 0xffd23f, 0xfff0b0, 0x0a0614, 0xbdf4ff].map((c) => new THREE.Color(c));
const HALO_COLOR = [0x66ccff, 0xc58bff, 0xffb347, 0xffe0a0, 0xff8a3d, 0x6ef0ff].map((c) => new THREE.Color(c));
const ORANGE = new THREE.Color(0xff7a2e);
const RED = new THREE.Color(0xff2e3a);
const WHITE = new THREE.Color(0xffffff);

const _dir = new THREE.Vector3();
const _tmp = new THREE.Color();

export class CoreObject {
  readonly root = new THREE.Group();
  readonly decor = new EraDecor();
  readonly body: THREE.Mesh;
  readonly light: THREE.PointLight;
  radius = 0.55;
  /** colour currently shown (for VFX tinting) */
  readonly color = new THREE.Color(BASE_COLOR[0]);

  private mat: THREE.MeshToonMaterial;
  private halo: THREE.Sprite;
  private face = new THREE.Group();
  private eyes: THREE.Mesh[] = [];
  private mouth: THREE.Mesh;
  private sq = 0;
  private sqv = 0;
  private squint = 0;
  private blink = 3;
  private baseColor = new THREE.Color(BASE_COLOR[0]);
  private haloColor = new THREE.Color(HALO_COLOR[0]);
  private faceAmount = 1;

  constructor() {
    this.mat = toon(0xffe36e, { emissive: 0x6a5410 });
    this.body = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), this.mat);
    addOutline(this.body, 0.06);
    this.root.add(this.decor.group, this.body);

    this.halo = glowSprite(0x66ccff, 4, 0.8);
    this.root.add(this.halo);

    this.light = new THREE.PointLight(0xffc27a, 2.6, 0, 0);
    this.root.add(this.light);

    // cute face
    const black = new THREE.MeshBasicMaterial({ color: 0x2a1650 });
    const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const x of [-0.3, 0.3]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), black);
      eye.scale.set(1, 1.35, 0.4);
      eye.position.set(x, 0.14, 0);
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), white);
      hl.position.set(0.03, 0.05, 0.1);
      eye.add(hl);
      this.face.add(eye);
      this.eyes.push(eye);
    }
    this.mouth = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 20, Math.PI), black);
    this.mouth.rotation.z = Math.PI;
    this.mouth.position.set(0, -0.12, 0);
    this.face.add(this.mouth);
    this.root.add(this.face);
  }

  /** Squash & Stretch kick: compress instantly, spring back with overshoot (~120 ms). */
  click(power = 1) {
    this.sq = -0.3 * Math.min(1.4, 0.8 + power * 0.2);
    this.sqv = 0;
    this.squint = 0.16;
  }

  update(
    dt: number,
    t: number,
    era: number,
    heat: number,
    charge01: number,
    collapse01: number,
    camera: THREE.Camera,
    combo: number,
  ) {
    // spring for squash/stretch
    const k = 420;
    const c = 17;
    this.sqv += (-k * this.sq - c * this.sqv) * dt;
    this.sq += this.sqv * dt;
    this.squint = Math.max(0, this.squint - dt);

    // size & colour per era
    const targetR = BASE_RADIUS[era];
    this.radius += (targetR - this.radius) * (1 - Math.exp(-dt * 2.2));
    this.baseColor.lerp(BASE_COLOR[era], 1 - Math.exp(-dt * 2));
    this.haloColor.lerp(HALO_COLOR[era], 1 - Math.exp(-dt * 2));

    // heat tint: yellow/blue → orange → red above 75%
    const h = Math.max(0, Math.min(1, (heat - 75) / 25));
    this.color.copy(this.baseColor);
    _tmp.copy(this.haloColor);
    if (h > 0) {
      const tint = era === 4 ? 0.0 : 1;
      this.color.lerp(ORANGE, Math.min(1, h * 2) * tint).lerp(RED, Math.max(0, h * 2 - 1) * tint);
      _tmp.lerp(ORANGE, Math.min(1, h * 2)).lerp(RED, Math.max(0, h * 2 - 1));
    }
    if (charge01 > 0) {
      this.color.lerp(WHITE, charge01 * 0.8);
      _tmp.lerp(WHITE, charge01 * 0.5);
    }
    this.mat.color.copy(this.color);
    if (era === 4) this.mat.emissive.setRGB(0, 0, 0);
    else this.mat.emissive.copy(this.color).multiplyScalar(0.5);
    (this.halo.material as THREE.SpriteMaterial).color.copy(_tmp);

    // pulse & shake
    const pulseSpeed = 2.2 + heat * 0.03 + combo * 0.1;
    const pulse = 1 + (era === 0 ? 0.08 : 0.04) * Math.sin(t * pulseSpeed);
    let sx = 0;
    let sy = 0;
    let sz = 0;
    const shakeAmt = h * 0.09 + charge01 * 0.25;
    if (shakeAmt > 0) {
      sx = (Math.random() - 0.5) * shakeAmt;
      sy = (Math.random() - 0.5) * shakeAmt;
      sz = (Math.random() - 0.5) * shakeAmt;
    }
    this.body.position.set(sx, sy, sz);

    const grow = (1 + charge01 * 0.7) * Math.max(0.001, 1 - collapse01 * 0.97);
    const r = this.radius * pulse * grow;
    this.body.scale.set(r * (1 - this.sq * 0.55), r * (1 + this.sq), r * (1 - this.sq * 0.55));
    this.body.visible = r > 0.01;

    const haloS = this.radius * (era === 4 ? 4.2 : 5.2) * (1 + 0.1 * Math.sin(t * 2.6)) * (1 + charge01 * 3) * (1 - collapse01 * 0.7);
    this.halo.scale.setScalar(haloS);
    (this.halo.material as THREE.SpriteMaterial).opacity = (era === 4 ? 0.45 : 0.8) * (1 + charge01);

    this.light.color.copy(_tmp).lerp(WHITE, 0.5);
    this.light.intensity = (2.4 + this.radius * 0.6) * (1 + charge01 * 2);

    // face visibility (cute spark/nebula/star only)
    const faceTarget = era <= 2 && collapse01 < 0.3 ? 1 : 0;
    this.faceAmount += (faceTarget - this.faceAmount) * (1 - Math.exp(-dt * 5));
    this.face.visible = this.faceAmount > 0.02;
    if (this.face.visible) {
      _dir.copy(camera.position).normalize();
      this.face.position.copy(_dir).multiplyScalar(this.radius * grow * 1.03);
      this.face.lookAt(camera.position);
      this.face.scale.setScalar(this.radius * grow * this.faceAmount);
      // blink / squint / worry
      this.blink -= dt;
      let eyeY = 1.35;
      if (this.blink < 0) {
        eyeY = 0.2;
        if (this.blink < -0.12) this.blink = 2 + Math.random() * 3;
      }
      if (this.squint > 0) eyeY = 0.25;
      const worried = heat > 75 || charge01 > 0;
      this.eyes.forEach((e) => e.scale.set(worried ? 1.2 : 1, worried ? 1.7 : eyeY, 0.4));
      // smile ↔ open "o" when clicked ↔ frown when hot
      if (worried) {
        this.mouth.rotation.z = 0;
        this.mouth.position.y = -0.3;
        this.mouth.scale.set(0.8, 0.8, 1);
      } else {
        this.mouth.rotation.z = Math.PI;
        this.mouth.position.y = -0.12;
        const open = this.squint > 0 ? 1.6 : 1;
        this.mouth.scale.set(open, open, 1);
      }
    }

    this.decor.update(dt, t, era, camera);
  }
}
