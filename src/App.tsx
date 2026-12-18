import { useEffect, useRef, useState } from 'react';
import './styles/main.css';
import { Game } from './Game';
import { HUD, BottomBar, ComboMeter, TapHint, Toasts } from './ui/HUD';
import { ShopUI } from './ui/ShopUI';
import { Modals } from './ui/Modals';
import { MainMenu, PauseScreen, GameOverScreen } from './ui/Screens';
import { isRTL, t } from './i18n/i18n';

export default function App() {
  const hostRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [, force] = useState(0);
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });

  useEffect(() => {
    const g = new Game(hostRef.current!, fxRef.current!, flashRef.current!);
    g.onChange = () => force((n) => n + 1);
    setGame(g);
    // UI refreshes ~10×/s; the 3D scene runs on its own 60fps loop
    const id = window.setInterval(() => force((n) => n + 1), 100);
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('resize', onResize);
      g.dispose();
      setGame(null);
    };
  }, []);

  const phase = game?.state.phase ?? 'menu';
  const shopOpen = game?.shopOpen ?? true;
  const rtl = isRTL();
  const mobile = size.w < 860;

  // keep the 3D subject centred in the free area between the HUD and the shop panel
  useEffect(() => {
    if (!game) return;
    let l = 0;
    let r = 0;
    let tp = 0;
    let b = 0;
    if (phase === 'menu') {
      if (mobile) b = size.h * 0.5;
      else if (rtl) r = 420;
      else l = 420;
    } else {
      tp = mobile ? 150 : 128;
      b = mobile ? 90 : 100;
      if (shopOpen) {
        if (mobile) b += size.h * 0.36;
        else if (rtl) l = 372;
        else r = 372;
      }
    }
    game.scene.setInsets(l, r, tp, b);
  }, [game, phase, shopOpen, rtl, mobile, size.w, size.h]);

  useEffect(() => {
    document.title = game ? t('app.title') : 'Universe Engine';
  });

  const inGame = game && phase !== 'menu';

  return (
    <>
      <div className="stage" data-phase={phase}>
        <div ref={hostRef} style={{ position: 'absolute', inset: 0 }} />
      </div>
      <div ref={fxRef} className="fx-layer" />
      <div ref={flashRef} className="flash" />

      {game && phase === 'menu' && <MainMenu g={game} />}

      {game && inGame && (
        <>
          <HUD g={game} />
          <ShopUI g={game} />
          <BottomBar g={game} />
          <ComboMeter g={game} />
          <TapHint g={game} />
        </>
      )}

      {game && phase === 'paused' && <PauseScreen g={game} />}
      {game && phase === 'gameover' && <GameOverScreen g={game} />}
      {game && <Toasts g={game} />}
      {game && <Modals g={game} />}
    </>
  );
}
