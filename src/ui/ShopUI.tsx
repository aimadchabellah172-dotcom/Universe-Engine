import type { Game } from '../Game';
import { t } from '../i18n/i18n';
import { GENERATORS, STABILIZERS, UPGRADES, PHYSICS } from '../core/ShopData';
import { fmt, genMult, globalMult, nextMilestone, heatMultFor, productionPerSec } from '../core/Economy';

const TABS: { id: 'gen' | 'stab' | 'upg' | 'phys'; icon: string }[] = [
  { id: 'gen', icon: '⚡' },
  { id: 'stab', icon: '❄️' },
  { id: 'upg', icon: '🚀' },
  { id: 'phys', icon: '🔮' },
];

export function ShopUI({ g }: { g: Game }) {
  const s = g.state;
  const tab = g.tab;

  return (
    <div className={`shop ${g.shopOpen ? '' : 'collapsed'}`}>
      <div className="shop-head">
        <span>🛒 {t('shop.title')}</span>
        <button
          className="round-btn"
          style={{ width: 34, height: 34, fontSize: 16 }}
          onClick={() => {
            g.shopOpen = false;
            g.changed();
          }}
          aria-label={t('common.close')}
        >
          ✕
        </button>
      </div>
      <div className="tabs">
        {TABS.map((x) => (
          <button
            key={x.id}
            className={`tab ${tab === x.id ? 'on' : ''}`}
            onClick={() => {
              g.tab = x.id;
              g.audio.pop();
              g.changed();
            }}
          >
            <span className="ti">{x.icon}</span>
            {t('shop.tab.' + x.id)}
          </button>
        ))}
      </div>

      <div className="shop-list">
        {tab === 'gen' && (
          <>
            <button className="btn cyan small" onClick={() => g.condense()} title={t('shop.condenseHint')}>
              🪨 {t('shop.condense')} · <small>{t('shop.condenseHint')}</small>
            </button>
            {GENERATORS.map((def) => {
              const n = s.owned[def.id] || 0;
              const c = s.costOf('gen', def.id);
              const can = s.canAfford(c.charge, c.matter);
              const per = def.prod * genMult(s, def.id) * globalMult(s);
              const nm = nextMilestone(n);
              return (
                <button key={def.id} className={`item ${can ? 'can' : ''}`} onClick={() => g.buy('gen', def.id)}>
                  <div className="item-icon">{def.icon}</div>
                  <div>
                    <div className="item-name">
                      {t('gen.' + def.id)} <span className="count">×{n}</span>
                    </div>
                    <div className="item-desc">
                      {t('shop.produces', fmt(per, 1))} · {t('shop.heat', fmt(def.heat * heatMultFor(s, def.id), 2))}
                    </div>
                    <div className="item-sub">
                      {n > 0 ? t('shop.total', fmt(per * n, 1)) + ' · ' : ''}
                      {nm ? t('shop.next', nm) : ''}
                    </div>
                  </div>
                  <div className="item-cost">
                    <span className={s.charge >= c.charge ? 'ok' : 'no'}>⚡{fmt(c.charge)}</span>
                    {c.matter > 0 && <span className={s.matter >= c.matter ? 'ok' : 'no'}>🪨{fmt(c.matter)}</span>}
                  </div>
                </button>
              );
            })}
          </>
        )}

        {tab === 'stab' &&
          STABILIZERS.map((def) => {
            const n = s.owned[def.id] || 0;
            const c = s.costOf('stab', def.id);
            const can = s.canAfford(c.charge, c.matter);
            return (
              <button key={def.id} className={`item ${can ? 'can' : ''}`} onClick={() => g.buy('stab', def.id)}>
                <div className="item-icon">{def.icon}</div>
                <div>
                  <div className="item-name">
                    {t('stab.' + def.id)} <span className="count">×{n}</span>
                  </div>
                  <div className="item-desc">{t('stab.' + def.id + '.desc')}</div>
                  {n > 0 && <div className="item-sub">{t('shop.cool', fmt(def.cool * n))}</div>}
                </div>
                <div className="item-cost">
                  <span className={s.charge >= c.charge ? 'ok' : 'no'}>⚡{fmt(c.charge)}</span>
                  {c.matter > 0 && <span className={s.matter >= c.matter ? 'ok' : 'no'}>🪨{fmt(c.matter)}</span>}
                </div>
              </button>
            );
          })}

        {tab === 'upg' &&
          UPGRADES.map((def) => {
            const done = !!s.upgrades[def.id];
            const can = !done && s.charge >= def.cost;
            return (
              <button
                key={def.id}
                className={`item ${done ? 'done' : can ? 'can' : ''}`}
                onClick={() => !done && g.buy('upg', def.id)}
              >
                <div className="item-icon">{def.icon}</div>
                <div>
                  <div className="item-name">{t('upg.' + def.id)}</div>
                  <div className="item-desc">{t('upg.' + def.id + '.desc')}</div>
                </div>
                <div className="item-cost">
                  {done ? <span className="ok">✔ {t('shop.bought')}</span> : <span className={can ? 'ok' : 'no'}>⚡{fmt(def.cost)}</span>}
                </div>
              </button>
            );
          })}

        {tab === 'phys' && (
          <>
            <div className="shop-note">🔮 {t('shop.dmHave', fmt(s.dm))}</div>
            {PHYSICS.map((def) => {
              const done = !!s.physics[def.id];
              const can = !done && s.dm >= def.dm;
              return (
                <button
                  key={def.id}
                  className={`item ${done ? 'done' : can ? 'can' : ''}`}
                  onClick={() => !done && g.buy('phys', def.id)}
                >
                  <div className="item-icon">{def.icon}</div>
                  <div>
                    <div className="item-name">{t('phys.' + def.id)}</div>
                    <div className="item-desc">{t('phys.' + def.id + '.desc')}</div>
                  </div>
                  <div className="item-cost">
                    {done ? <span className="ok">✔ {t('shop.bought')}</span> : <span className={can ? 'ok-dm' : 'no'}>🔮{def.dm}</span>}
                  </div>
                </button>
              );
            })}
          </>
        )}
        {tab !== 'phys' && s.prod > 0 && <div className="shop-note">⚡ {fmt(productionPerSec(s), 1)}/s</div>}
      </div>
    </div>
  );
}
