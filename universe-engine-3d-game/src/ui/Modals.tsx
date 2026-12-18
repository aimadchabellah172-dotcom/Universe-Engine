import type { ReactNode } from 'react';
import type { Game } from '../Game';
import type { Quality } from '../scene3d/SceneManager';
import { t, LANGUAGES, getLanguage } from '../i18n/i18n';
import { ACHIEVEMENTS } from '../core/Achievements';
import { fmt, fmtTime, crunchDM, productionPerSec } from '../core/Economy';
import type { ScoreEntry } from '../core/GameState';

function Modal({ title, icon, onClose, children }: { title: string; icon: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="overlay" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card">
        <h2>
          <span>{icon}</span> {title}
          <button className="round-btn x" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </h2>
        {children}
      </div>
    </div>
  );
}

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="seg">
      <button className={on ? 'on' : ''} onClick={() => onChange(true)}>
        {t('common.on')}
      </button>
      <button className={!on ? 'on' : ''} onClick={() => onChange(false)}>
        {t('common.off')}
      </button>
    </div>
  );
}

export function ScoreTable({ scores, highlight }: { scores: ScoreEntry[]; highlight?: number }) {
  if (!scores.length) return <p style={{ color: 'var(--muted)', textAlign: 'center' }}>{t('sc.empty')}</p>;
  const medals = ['🥇', '🥈', '🥉'];
  return (
    <table className="scores">
      <thead>
        <tr>
          <th>#</th>
          <th>{t('hud.score')}</th>
          <th>{t('sc.era')}</th>
          <th>{t('sc.dm')}</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {scores.map((s, i) => (
          <tr key={s.date + '-' + i} className={highlight === i + 1 ? 'me' : ''}>
            <td className="medal">{medals[i] ?? i + 1}</td>
            <td>{fmt(s.score)}</td>
            <td>{t('era.' + s.era)}</td>
            <td>🔮 {s.dm}</td>
            <td title={new Date(s.date).toLocaleString()}>{s.kind === 'crunch' ? '🌌' : '💥'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Modals({ g }: { g: Game }) {
  const s = g.state;
  const m = g.modal;
  const close = () => g.setModal(null);
  const cfg = g.settings;

  if (!m) return null;

  if (m === 'language')
    return (
      <Modal title={t('menu.language')} icon="🌐" onClose={close}>
        <div className="lang-grid">
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              className={`btn ${getLanguage() === l.code ? 'gold on' : ''}`}
              onClick={() => {
                g.update('lang', l.code);
                g.audio.pop();
                close();
              }}
            >
              {l.name}
            </button>
          ))}
        </div>
      </Modal>
    );

  if (m === 'settings')
    return (
      <Modal title={t('set.title')} icon="⚙️" onClose={close}>
        <div className="row">
          <span className="k">{t('set.language')}</span>
          <button className="btn small" onClick={() => g.setModal('language')}>
            🌐 {LANGUAGES.find((l) => l.code === getLanguage())?.name}
          </button>
        </div>
        <div className="row">
          <span className="k">🔊 {t('set.sfx')}</span>
          <input type="range" min={0} max={1} step={0.05} value={cfg.sfxVol} onChange={(e) => g.update('sfxVol', +e.target.value)} />
          <Toggle on={cfg.sfxOn} onChange={(v) => g.update('sfxOn', v)} />
        </div>
        <div className="row">
          <span className="k">🎵 {t('set.bgm')}</span>
          <input type="range" min={0} max={1} step={0.05} value={cfg.bgmVol} onChange={(e) => g.update('bgmVol', +e.target.value)} />
          <Toggle on={cfg.bgmOn} onChange={(v) => g.update('bgmOn', v)} />
        </div>
        <div className="row">
          <span className="k">🎨 {t('set.quality')}</span>
          <div className="seg">
            {(['low', 'med', 'high'] as Quality[]).map((q) => (
              <button key={q} className={cfg.quality === q ? 'on' : ''} onClick={() => g.update('quality', q)}>
                {t('set.' + q)}
              </button>
            ))}
          </div>
        </div>
        <div className="row">
          <span className="k">📳 {t('set.shake')}</span>
          <Toggle on={cfg.shake} onChange={(v) => g.update('shake', v)} />
        </div>
        <div className="row" style={{ justifyContent: 'center', gap: 10, flexWrap: 'wrap', paddingTop: 14 }}>
          <button className="btn cyan small" onClick={() => g.manualSave()}>
            💾 {t('set.save')}
          </button>
          <button
            className="btn pink small"
            onClick={() => {
              if (window.confirm(t('set.resetConfirm'))) g.resetSave();
            }}
          >
            🗑️ {t('set.reset')}
          </button>
        </div>
      </Modal>
    );

  if (m === 'achievements') {
    const got = ACHIEVEMENTS.filter((a) => s.ach[a.id]).length;
    return (
      <Modal title={`${t('ach.title')} ${got}/${ACHIEVEMENTS.length}`} icon="🏆" onClose={close}>
        <div className="ach-grid">
          {ACHIEVEMENTS.map((a) => (
            <div key={a.id} className={`ach ${s.ach[a.id] ? 'got' : ''}`}>
              <div className="ach-ic">{a.icon}</div>
              <div>
                <b>{t('ach.' + a.id)}</b>
                <p>{t(`ach.${a.id}.desc`)}</p>
                <div className="rw">
                  🎁 {t('ach.reward')}: {t(`ach.${a.id}.reward`)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </Modal>
    );
  }

  if (m === 'stats') {
    const rows: [string, string][] = [
      [t('stats.clicks'), fmt(s.stats.clicks)],
      [t('stats.total'), fmt(s.stats.totalCharge)],
      [t('stats.run'), fmt(s.runCharge)],
      [t('stats.prod'), fmt(productionPerSec(s), 1) + '/s'],
      [t('stats.novas'), String(s.stats.supernovas)],
      [t('stats.crunches'), String(s.stats.crunches)],
      [t('stats.comets'), String(s.stats.comets)],
      [t('stats.combo'), '×' + s.stats.maxCombo],
      [t('stats.dark'), fmt(s.lifetimeDM)],
      [t('stats.time'), fmtTime(s.stats.playTime)],
    ];
    return (
      <Modal title={t('stats.title')} icon="📊" onClose={close}>
        {rows.map(([k, v]) => (
          <div className="row" key={k}>
            <span className="k">{k}</span>
            <span className="v">{v}</span>
          </div>
        ))}
      </Modal>
    );
  }

  if (m === 'scores')
    return (
      <Modal title={t('sc.title')} icon="🥇" onClose={close}>
        <ScoreTable scores={s.highScores} />
      </Modal>
    );

  if (m === 'crunch')
    return (
      <Modal title={t('crunch.title')} icon="🌌" onClose={close}>
        <p style={{ lineHeight: 1.5 }}>{t('crunch.desc', crunchDM(s))}</p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 14 }}>
          <button className="btn ghost" onClick={close}>
            {t('common.cancel')}
          </button>
          <button className="btn pink big" onClick={() => g.startCrunch()}>
            🌌 {t('crunch.confirm')}
          </button>
        </div>
      </Modal>
    );

  if (m === 'exit')
    return (
      <Modal title={t('menu.exit')} icon="👋" onClose={close}>
        <p style={{ lineHeight: 1.5, textAlign: 'center', fontSize: 18 }}>🌠 {t('menu.exitMsg')}</p>
        <div style={{ textAlign: 'center' }}>
          <button className="btn gold" onClick={close}>
            {t('common.close')}
          </button>
        </div>
      </Modal>
    );

  return null;
}
