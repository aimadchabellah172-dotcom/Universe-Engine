import type { CSSProperties } from 'react';
import type { Game } from '../Game';
import { t } from '../i18n/i18n';
import { ERAS, eraProgress, crunchReady } from '../core/Eras';
import { fmt, safeLimit, matterPerSec, mods, comboMult } from '../core/Economy';
import { ABILITIES } from '../core/Abilities';

export function HUD({ g }: { g: Game }) {
  const s = g.state;
  const era = s.era;
  const next = era < 5 ? era + 1 : 6;
  const prog = eraProgress(s, next);
  const safe = safeLimit(s);
  const mps = matterPerSec(s);
  const heatWarn = s.heat > safe;
  const stabWarn = s.stability < 25;
  const cfg = g.settings;

  return (
    <>
      <div className="hud-top">
        <div className="era-card">
          <div className="era-name">
            <span style={{ color: ERAS[era].color }}>●</span> {t('era.' + era)}
            <small>
              {t('hud.score')} {fmt(Math.floor(s.runCharge * (1 + 0.5 * era)))}
            </small>
          </div>
          <div className="era-goal">
            {t('hud.next')}: {t(`era.${next}.goal`)}
          </div>
          <div className="bar">
            <i style={{ width: `${Math.round(prog * 100)}%` }} />
          </div>
        </div>

        <div className="chips">
          <div className="chip">
            <span className="ic">⚡</span>
            <div>
              <div className="lbl">{t('hud.charge')}</div>
              <div className="val">{fmt(s.charge)}</div>
              <div className="sub">+{fmt(s.prod, 1)}/s</div>
            </div>
          </div>
          <div className="chip">
            <span className="ic">🪨</span>
            <div>
              <div className="lbl">{t('hud.matter')}</div>
              <div className="val">{fmt(s.matter)}</div>
              <div className="sub">{mps > 0 ? `+${fmt(mps, 1)}/s` : '\u00A0'}</div>
            </div>
          </div>
          <div className="chip dm">
            <span className="ic">🔮</span>
            <div>
              <div className="lbl">{t('hud.dark')}</div>
              <div className="val">{fmt(s.dm)}</div>
              <div className="sub">{s.lifetimeDM > 0 ? `×${(1 + 0.05 * s.lifetimeDM).toFixed(2)}` : '\u00A0'}</div>
            </div>
          </div>
        </div>

        <div className="top-btns">
          <button className="round-btn" onClick={() => g.pause()} aria-label={t('pause.title')}>
            ⏸
          </button>
          <button className={`round-btn ${cfg.sfxOn ? '' : 'off'}`} onClick={() => g.update('sfxOn', !cfg.sfxOn)} aria-label={t('set.sfx')}>
            {cfg.sfxOn ? '🔊' : '🔇'}
          </button>
          <button className={`round-btn ${cfg.bgmOn ? '' : 'off'}`} onClick={() => g.update('bgmOn', !cfg.bgmOn)} aria-label={t('set.bgm')}>
            🎵
          </button>
          <button className="round-btn" onClick={() => g.setModal('settings')} aria-label={t('menu.settings')}>
            ⚙️
          </button>
        </div>

        <div className="gauges">
          <div className={`gauge heat ${heatWarn ? 'warn' : ''}`}>
            <div className="track" />
            <div className="mask" style={{ width: `${100 - s.heat}%` }} />
            <div className="mark" style={{ insetInlineStart: `${safe}%` }} />
            <div className="txt">
              🔥 {t('hud.heat')}
              <b>{Math.round(s.heat)}%</b>
            </div>
          </div>
          <div className={`gauge stab ${stabWarn ? 'warn' : ''}`}>
            <div className="track" />
            <div className="mask" style={{ width: `${100 - s.stability}%` }} />
            <div className="txt">
              🛡️ {t('hud.stability')}
              <b>{Math.round(s.stability)}%</b>
            </div>
          </div>
        </div>
      </div>

      <div className="buffs">
        {s.surgeT > 0 && <div className="buff">🔥 ×5 · {Math.ceil(s.surgeT)}s</div>}
        {s.boostT > 0 && <div className="buff">☄️ ×3 · {Math.ceil(s.boostT)}s</div>}
      </div>

      {stabWarn && s.phase === 'playing' && (
        <>
          <div className="danger-vignette" />
          <div className="danger-msg">⚠️ {t('hud.danger')}</div>
        </>
      )}
    </>
  );
}

export function ComboMeter({ g }: { g: Game }) {
  const s = g.state;
  if (s.combo < 3 || s.phase !== 'playing') return null;
  const max = mods(s).comboMax;
  return (
    <div className={`combo ${s.combo >= 20 ? 'hot' : ''}`}>
      <span className="num" key={s.combo}>
        {t('hud.combo')} ×{s.combo}
      </span>
      <div style={{ fontSize: 13, opacity: 0.9 }}>
        ⚡ ×{comboMult(s.combo).toFixed(2)}
      </div>
      <div className="cbar">
        <i style={{ width: `${(s.combo / max) * 100}%` }} />
      </div>
    </div>
  );
}

export function TapHint({ g }: { g: Game }) {
  const s = g.state;
  if (s.phase !== 'playing' || s.stats.clicks > 6 || !g.tapHintVisible) return null;
  return <div className="tap-hint">👆 {t('hud.tap')}</div>;
}

export function BottomBar({ g }: { g: Game }) {
  const s = g.state;
  const ready = crunchReady(s);
  return (
    <div className="bottom-bar">
      <div className="bar-group">
        {ABILITIES.map((a) => {
          const cd = s.cooldowns[a.id] || 0;
          const frac = cd / a.cooldown;
          const active = a.id === 'surge' && s.surgeT > 0;
          return (
            <button
              key={a.id}
              className={`ability ${cd <= 0 ? 'ready nocd' : ''} ${active ? 'active' : ''}`}
              style={{ ['--cd' as string]: `${frac * 360}deg` } as CSSProperties}
              onClick={() => g.useAbility(a.id)}
              title={`${t('ab.' + a.id)} — ${t('ab.' + a.id + '.desc')}`}
              aria-label={t('ab.' + a.id)}
            >
              <span className="cd" />
              <span className="ab-icon">{a.icon}</span>
              {cd > 0 && <span className="ab-time">{Math.ceil(cd)}</span>}
              <span className="ab-key">{a.key}</span>
            </button>
          );
        })}
      </div>
      <div className="bar-group">
        <button className="round-btn" onClick={() => g.setModal('achievements')} aria-label={t('ach.title')} title={t('ach.title')}>
          🏆
        </button>
        <button className="round-btn" onClick={() => g.setModal('stats')} aria-label={t('stats.title')} title={t('stats.title')}>
          📊
        </button>
        <button
          className="round-btn"
          style={{ display: g.shopOpen ? 'none' : undefined }}
          onClick={() => {
            g.shopOpen = true;
            g.changed();
          }}
          aria-label={t('shop.title')}
        >
          🛒
        </button>
        <button
          className={`btn pink crunch-btn ${ready ? 'ready' : 'locked'}`}
          onClick={() => {
            if (ready) g.setModal('crunch');
            else g.toast(t('crunch.locked'), '🔒', 3);
          }}
        >
          <span className="em">🌌</span>
          <span>{t('crunch.btn')}</span>
        </button>
      </div>
    </div>
  );
}

export function Toasts({ g }: { g: Game }) {
  return (
    <div className="toasts">
      {g.toasts.map((x) => (
        <div key={x.id} className="toast">
          <span>{x.icon}</span>
          {x.text}
        </div>
      ))}
    </div>
  );
}
