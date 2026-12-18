import type { Game } from '../Game';
import { t, LANGUAGES, getLanguage } from '../i18n/i18n';
import { fmt, fmtTime } from '../core/Economy';
import { ScoreTable } from './Modals';

export function MainMenu({ g }: { g: Game }) {
  const s = g.state;
  const lang = LANGUAGES.find((l) => l.code === getLanguage());
  return (
    <>
      <div className="menu">
        <h1 className="logo">{t('app.title')}</h1>
        <p className="tag">{t('app.tagline')}</p>
        <button className="btn gold big" onClick={() => g.start()}>
          ▶ {s.hasSave ? t('menu.continue') : t('menu.play')}
        </button>
        <button className="btn" onClick={() => g.setModal('scores')}>
          🥇 {t('menu.scores')}
        </button>
        <button className="btn" onClick={() => g.setModal('settings')}>
          ⚙️ {t('menu.settings')}
        </button>
        <button className="btn cyan" onClick={() => g.setModal('language')}>
          🌐 {t('menu.language')} · {lang?.name}
        </button>
        <button className="btn ghost" onClick={() => g.setModal('exit')}>
          🚪 {t('menu.exit')}
        </button>
      </div>
      <div className="menu-foot">Space · Q W E · P</div>
    </>
  );
}

export function PauseScreen({ g }: { g: Game }) {
  if (g.modal) return null;
  return (
    <div className="overlay">
      <div className="card" style={{ textAlign: 'center', width: 'min(380px,100%)' }}>
        <h2 style={{ justifyContent: 'center', fontSize: 34 }}>⏸ {t('pause.title')}</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'stretch' }}>
          <button className="btn gold big" onClick={() => g.resume()}>
            ▶ {t('pause.resume')}
          </button>
          <button className="btn" onClick={() => g.setModal('settings')}>
            ⚙️ {t('menu.settings')}
          </button>
          <button className="btn ghost" onClick={() => g.toMenu()}>
            🏠 {t('menu.back')}
          </button>
        </div>
        <p style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 0 }}>{t('pause.hint')}</p>
      </div>
    </div>
  );
}

export function GameOverScreen({ g }: { g: Game }) {
  const s = g.state;
  const sum = s.summary;
  if (!sum || g.modal) return null;
  const crunch = sum.kind === 'crunch';
  return (
    <div className="overlay">
      <div className="card" style={{ width: 'min(480px,100%)' }}>
        <h1 className={`go-title ${crunch ? 'crunch' : ''}`}>{crunch ? '🌌 ' + t('go.crunch') : '💥 ' + t('go.nova')}</h1>
        <p className="go-msg">{crunch ? t('go.crunchMsg') : t('go.novaMsg')}</p>
        <div className="go-dm">🔮 {t('go.dm', sum.dm)}</div>
        <div className="go-score">
          <div>
            <b>{fmt(sum.score)}</b>
            <span>{t('go.score')}</span>
          </div>
          <div>
            <b style={{ fontSize: 16 }}>{t('era.' + sum.era)}</b>
            <span>{t('sc.era')}</span>
          </div>
          <div>
            <b>{fmtTime(sum.time)}</b>
            <span>{t('stats.time')}</span>
          </div>
        </div>
        {sum.rank > 0 && <div className="rank-badge">🏅 {t('go.rank', sum.rank)}</div>}
        <details style={{ marginBottom: 12 }}>
          <summary style={{ cursor: 'pointer', color: 'var(--muted)', textAlign: 'center' }}>🥇 {t('sc.title')}</summary>
          <ScoreTable scores={s.highScores} highlight={sum.rank} />
        </details>
        <div style={{ textAlign: 'center' }}>
          <button className="btn gold big" onClick={() => g.restart()}>
            🔄 {t('go.restart')}
          </button>
          <p style={{ color: 'var(--muted)', fontSize: 13, margin: '10px 0 0' }}>{t('go.hint')}</p>
        </div>
      </div>
    </div>
  );
}
