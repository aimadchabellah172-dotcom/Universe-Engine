import { GameState, EXPLODE_TIME, CRUNCH_TIME } from './core/GameState';
import { activateAbility } from './core/Abilities';
import { mods, fmt, clickValue } from './core/Economy';
import { SceneManager, type Quality, type SceneView } from './scene3d/SceneManager';
import { AudioManager } from './audio/AudioManager';
import { ERAS } from './core/Eras';
import { t, setLanguage, detectLanguage } from './i18n/i18n';

export interface Settings {
  lang: string;
  sfxOn: boolean;
  bgmOn: boolean;
  sfxVol: number;
  bgmVol: number;
  quality: Quality;
  shake: boolean;
}

export interface Toast {
  id: number;
  text: string;
  icon: string;
  ttl: number;
}

export type ModalId = null | 'settings' | 'achievements' | 'stats' | 'language' | 'scores' | 'crunch' | 'exit';

const SETTINGS_KEY = 'universe-engine-settings-v1';
const DEMO_VIEW: SceneView = {
  era: 2,
  owned: { hydrogen: 8, dust: 5, rocky: 3, gas: 2 },
  heat: 0,
  combo: 0,
};

export class Game {
  readonly state = new GameState();
  readonly audio = new AudioManager();
  scene!: SceneManager;
  settings: Settings;
  toasts: Toast[] = [];
  modal: ModalId = null;
  shopOpen = true;
  tab: 'gen' | 'stab' | 'upg' | 'phys' = 'gen';
  onChange: () => void = () => {};

  private container: HTMLElement;
  private fxLayer: HTMLElement;
  private flashEl: HTMLElement;
  private raf = 0;
  private last = 0;
  private toastId = 1;
  private orbTimer = 6;
  private cometTimer = 28;
  private lastKeyTap = 0;
  private lastNeedToast = 0;
  private dangerOn = false;
  private disposers: (() => void)[] = [];
  private pointerBlocking = false;
  private firstTapDone = false;
  tapHintVisible = true;

  constructor(container: HTMLElement, fxLayer: HTMLElement, flashEl: HTMLElement) {
    this.container = container;
    this.fxLayer = fxLayer;
    this.flashEl = flashEl;
    this.settings = this.loadSettings();
    setLanguage(this.settings.lang);
    this.scene = new SceneManager(container);
    this.applySettings();
    this.audio.setEra(this.state.era);
    this.bindState();
    this.bindInput();
    this.scene.orbits.onSpawn = (pos, id) => {
      const col = ({ hydrogen: 0x7be3ff, dust: 0xc4a8ff, rocky: 0x8fe6c4, gas: 0xffc27a, dwarf: 0xff9a6a, neutron: 0x8fd0ff } as Record<string, number>)[id];
      if (this.state.phase === 'playing') this.scene.popAt(this.scene.world.worldToLocal(pos.clone()), col, 10);
    };
    const ro = new ResizeObserver(() => this.scene.resize());
    ro.observe(container);
    this.disposers.push(() => ro.disconnect());
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  // ---------------- settings ----------------
  private loadSettings(): Settings {
    const def: Settings = {
      lang: detectLanguage(),
      sfxOn: true,
      bgmOn: true,
      sfxVol: 0.7,
      bgmVol: 0.5,
      quality: /Android|iPhone|iPad|Mobi/i.test(navigator.userAgent) ? 'med' : 'high',
      shake: true,
    };
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) return { ...def, ...JSON.parse(raw) };
    } catch {
      /* ignore */
    }
    return def;
  }

  applySettings() {
    const s = this.settings;
    setLanguage(s.lang);
    this.audio.sfxOn = s.sfxOn;
    this.audio.bgmOn = s.bgmOn;
    this.audio.sfxVol = s.sfxVol;
    this.audio.bgmVol = s.bgmVol;
    this.audio.applyVolumes();
    this.scene.setQuality(s.quality);
    this.scene.shakeEnabled = s.shake;
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
    } catch {
      /* ignore */
    }
    this.changed();
  }

  update<K extends keyof Settings>(key: K, value: Settings[K]) {
    this.settings[key] = value;
    this.applySettings();
  }

  changed() {
    this.onChange();
  }

  // ---------------- helpers ----------------
  toast(text: string, icon = '✨', ttl = 3.2) {
    this.toasts.push({ id: this.toastId++, text, icon, ttl });
    if (this.toasts.length > 4) this.toasts.shift();
    this.changed();
  }

  private flash(color: string, dur = 700, strength = 0.85) {
    this.flashEl.style.background = color;
    this.flashEl.animate([{ opacity: strength }, { opacity: 0 }], { duration: dur, easing: 'ease-out' });
  }

  private floatText(x: number, y: number, text: string, cls = '') {
    const el = document.createElement('div');
    el.className = 'float-text ' + cls;
    el.textContent = text;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    this.fxLayer.appendChild(el);
    while (this.fxLayer.childElementCount > 36) this.fxLayer.firstElementChild?.remove();
    setTimeout(() => el.remove(), 1000);
  }

  private localPoint(e: { clientX: number; clientY: number }) {
    const r = this.container.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  // ---------------- state events ----------------
  private bindState() {
    const s = this.state;
    s.on('buy', (kind: string) => {
      if (kind === 'upg' || kind === 'phys') {
        this.audio.chime(kind === 'phys' ? 5 : 0);
        this.scene.addShake(0.08);
        this.scene.vfx.shockwave(this.scene.core.body.position, 0xffe066, 5, 0.6);
      } else {
        this.audio.pop();
        this.scene.addShake(0.04);
      }
      this.changed();
    });
    s.on('era', (era: number) => {
      this.audio.fanfare();
      this.audio.setEra(era);
      this.scene.eraBurst(era);
      this.flash(ERAS[era].color, 1100, 0.6);
      this.toast(t('toast.era', t('era.' + era)), '🌠', 4.2);
    });
    s.on('ach', (id: string) => {
      this.audio.chime(7);
      this.toast(t('toast.ach', t('ach.' + id)), '🏆', 4);
    });
    s.on('explodeStart', (kind: string) => {
      this.audio.setDanger(false);
      this.dangerOn = false;
      if (kind === 'supernova') this.audio.charge(EXPLODE_TIME);
      else this.audio.crunch();
      this.modal = null;
      this.changed();
    });
    s.on('supernova', () => this.afterExplosion('supernova'));
    s.on('crunch', () => this.afterExplosion('crunch'));
  }

  private afterExplosion(kind: 'supernova' | 'crunch') {
    this.audio.explosion();
    this.scene.explode(kind);
    this.audio.setEra(0);
    this.flash('#ffffff', 1400, 1);
    this.orbTimer = 6;
    this.cometTimer = 28;
    this.scene.orbs.items.splice(0).forEach((o) => this.scene.orbs.group.remove(o.obj));
    this.scene.comets.kill();
    this.changed();
  }

  // ---------------- input ----------------
  private bindInput() {
    const c = this.container;
    const down = (e: PointerEvent) => {
      this.audio.init();
      if (this.state.phase !== 'playing') return;
      const p = this.localPoint(e);
      const hit = this.scene.pick(p.x, p.y);
      if (!hit) return;
      this.pointerBlocking = true;
      this.scene.controls.enabled = false;
      if (hit.type === 'core') this.tapCore(p.x, p.y);
      else if (hit.type === 'orb') this.collectOrb(hit.index);
      else this.catchComet();
    };
    const up = () => {
      if (this.pointerBlocking) {
        this.pointerBlocking = false;
        this.scene.controls.enabled = true;
      }
    };
    c.addEventListener('pointerdown', down, { capture: true });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);

    const key = (e: KeyboardEvent) => {
      this.audio.init();
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const ph = this.state.phase;
      if (e.code === 'Escape') {
        if (this.modal) {
          this.setModal(null);
        } else if (ph === 'playing') this.pause();
        else if (ph === 'paused') this.resume();
        return;
      }
      if (this.modal) return;
      switch (e.code) {
        case 'Space':
        case 'Enter':
          e.preventDefault();
          if (ph === 'playing') {
            const now = performance.now();
            if (e.repeat && now - this.lastKeyTap < 70) return;
            this.lastKeyTap = now;
            this.tapCore();
          } else if (ph === 'gameover' && !e.repeat) this.restart();
          break;
        case 'KeyR':
          if (ph === 'gameover') this.restart();
          break;
        case 'KeyP':
          if (ph === 'playing') this.pause();
          else if (ph === 'paused') this.resume();
          break;
        case 'Digit1':
        case 'KeyQ':
          this.useAbility('vent');
          break;
        case 'Digit2':
        case 'KeyW':
          this.useAbility('surge');
          break;
        case 'Digit3':
        case 'KeyE':
          this.useAbility('pull');
          break;
        case 'KeyM': {
          const off = this.settings.sfxOn || this.settings.bgmOn;
          this.settings.sfxOn = !off;
          this.settings.bgmOn = !off;
          this.applySettings();
          break;
        }
      }
    };
    const keyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') e.preventDefault();
    };
    const blurBtn = () => {
      const a = document.activeElement as HTMLElement | null;
      if (a && a.tagName === 'BUTTON') a.blur();
    };
    const vis = () => {
      if (document.hidden && this.state.phase === 'playing') this.pause();
      if (document.hidden) this.state.save();
    };
    const unload = () => this.state.save();
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('click', blurBtn);
    window.addEventListener('pointerup', blurBtn);
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('beforeunload', unload);
    this.disposers.push(() => {
      c.removeEventListener('pointerdown', down, { capture: true } as EventListenerOptions);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('click', blurBtn);
      window.removeEventListener('pointerup', blurBtn);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('beforeunload', unload);
    });
  }

  // ---------------- gameplay actions ----------------
  tapCore(x?: number, y?: number) {
    const r = this.state.tapCore();
    if (!r) return;
    this.audio.click(r.combo);
    this.scene.clickEffect(r.value, r.combo);
    const cs = this.scene.coreScreen();
    const px = x ?? cs.x + (Math.random() - 0.5) * 60;
    const py = y ?? cs.y - 30;
    const cls = r.combo >= 20 ? 'hot' : r.combo >= 8 ? 'warm' : '';
    this.floatText(px + (Math.random() - 0.5) * 30, py - 20, '+' + fmt(r.value, 1), cls);
    if (!this.firstTapDone) {
      this.firstTapDone = true;
      this.tapHintVisible = false;
    }
    this.changed();
  }

  private collectOrb(i: number) {
    const v = this.scene.collectOrb(i);
    if (v <= 0) return;
    this.state.addCharge(v);
    this.audio.collect();
    const cs = this.scene.coreScreen();
    this.floatText(cs.x, cs.y - 60, '+' + fmt(v), 'orb');
  }

  private catchComet() {
    if (!this.scene.cometActive) return;
    this.scene.collectComet();
    const dur = mods(this.state).cometTime;
    this.state.boostT = dur;
    this.state.stats.comets++;
    this.audio.chime(12);
    this.flash('#7be3ff', 500, 0.35);
    this.toast(t('toast.comet', dur), '☄️');
  }

  buy(kind: 'gen' | 'stab' | 'upg' | 'phys', id: string) {
    if (!this.state.buy(kind, id)) {
      this.audio.error();
      const now = performance.now();
      if (now - this.lastNeedToast > 1500) {
        this.lastNeedToast = now;
        this.toast(t('toast.need'), '🚫', 1.6);
      }
    }
    this.changed();
  }

  condense() {
    const gain = this.state.condense(0.25);
    if (gain > 0) {
      this.audio.condense();
      this.toast(t('toast.condense', fmt(gain)), '🪨', 1.6);
    } else {
      this.audio.error();
    }
    this.changed();
  }

  useAbility(id: string) {
    const s = this.state;
    if (!activateAbility(s, id)) {
      if (s.phase === 'playing') this.audio.error();
      return;
    }
    this.audio.ability(id);
    const origin = this.scene.core.body.position;
    if (id === 'vent') {
      this.scene.vfx.shockwave(origin, 0x8fe6ff, 12, 0.9);
      this.scene.vfx.burst(origin.clone(), 40, 0x8fe6ff, 8, 0.3, 1);
      this.flash('#8fe6ff', 600, 0.4);
    } else if (id === 'surge') {
      this.scene.vfx.shockwave(origin, 0xff9a3d, 14, 0.9);
      this.scene.vfx.burst(origin.clone(), 50, 0xffb347, 9, 0.3, 1);
      this.scene.addShake(0.4);
      this.flash('#ff9a3d', 600, 0.4);
    } else {
      const { value } = this.scene.collectAllOrbs();
      if (value > 0) s.addCharge(value);
      if (this.scene.cometActive) this.catchComet();
      const matter = Math.floor(10 + s.prod * 0.02 + value / 200);
      s.addMatter(matter);
      this.scene.vfx.shockwave(origin, 0xc58bff, 16, 1);
      this.scene.addShake(0.2);
      this.toast(t('toast.pull', fmt(matter)), '🧲');
    }
    this.changed();
  }

  // ---------------- flow ----------------
  start() {
    this.audio.init();
    const s = this.state;
    if (s.phase !== 'menu') return;
    s.phase = 'playing';
    this.audio.setEra(s.era);
    this.scene.controls.enabled = true;
    if (s.offlineGain > 0) {
      this.toast(t('toast.offline', fmt(s.offlineGain)), '😴', 5);
      s.offlineGain = 0;
    }
    this.modal = null;
    this.changed();
  }

  pause() {
    if (this.state.phase !== 'playing') return;
    this.state.phase = 'paused';
    this.state.save();
    this.changed();
  }

  resume() {
    if (this.state.phase !== 'paused') return;
    this.state.phase = 'playing';
    this.modal = null;
    this.changed();
  }

  toMenu() {
    const s = this.state;
    if (s.phase === 'gameover') s.phase = 'playing';
    s.save();
    s.phase = 'menu';
    this.audio.setDanger(false);
    this.dangerOn = false;
    this.modal = null;
    this.changed();
  }

  restart() {
    this.state.restart();
    this.audio.setEra(0);
    this.audio.pop();
    this.changed();
  }

  startCrunch() {
    if (this.state.beginCrunch()) {
      this.modal = null;
      this.changed();
    }
  }

  setModal(m: ModalId) {
    this.modal = m;
    this.changed();
  }

  manualSave() {
    this.state.save();
    this.toast(t('set.saved'), '💾', 1.8);
  }

  resetSave() {
    this.state.wipe();
    this.audio.setEra(0);
    this.modal = null;
    this.changed();
  }

  // ---------------- main loop ----------------
  private loop = (ts: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.1, (ts - this.last) / 1000);
    this.last = ts;
    const s = this.state;

    if (s.phase === 'playing') this.spawnTick(dt);
    s.update(dt);

    for (const tt of this.toasts) tt.ttl -= dt;
    if (this.toasts.length && this.toasts[0].ttl <= 0) {
      this.toasts = this.toasts.filter((x) => x.ttl > 0);
    }

    const demo = s.phase === 'menu';
    const view: SceneView = demo
      ? DEMO_VIEW
      : { era: s.era, owned: s.owned, heat: s.phase === 'exploding' ? 100 : s.heat, combo: s.combo };
    const charge = s.phase === 'exploding' ? Math.min(1, s.phaseT / EXPLODE_TIME) : 0;
    const collapse = s.phase === 'crunching' ? Math.min(1, s.phaseT / CRUNCH_TIME) : 0;
    if (charge > 0) this.scene.addShake(0.02 + charge * 0.03);
    if (collapse > 0) this.scene.addShake(0.015 + collapse * 0.03);
    this.scene.update(dt, view, { charge, collapse, paused: s.phase === 'paused', demo });

    const danger = s.phase === 'playing' && s.stability < 25;
    if (danger !== this.dangerOn) {
      this.dangerOn = danger;
      this.audio.setDanger(danger);
    }
  };

  private spawnTick(dt: number) {
    const s = this.state;
    this.orbTimer -= dt;
    if (this.orbTimer <= 0) {
      this.orbTimer = 9 + Math.random() * 7;
      this.scene.spawnOrb(Math.max(25, s.prod * 8, clickValue(s) * 20));
    }
    this.cometTimer -= dt;
    if (this.cometTimer <= 0) {
      this.cometTimer = 50 + Math.random() * 40;
      if (!this.scene.cometActive) {
        this.scene.spawnComet();
        this.audio.whoosh();
      }
    }
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.disposers.forEach((d) => d());
    this.state.save();
    this.audio.dispose();
    this.scene.dispose();
  }
}
