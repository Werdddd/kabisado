'use client';
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from 'react';
import { question } from '@/game/engine';
import { GROUPS } from '@/game/modes';
import { connectPeer } from '@/game/net';
import { GameStore, initialState } from '@/game/store';
import type { State, View } from '@/game/types';
import { EndScreen, SentScreen } from './finish';
import { AnswerScreen, GuessScreen, PassScreen, RevealScreen, WaitScreen } from './play';
import { Scene } from './Scene';
import { ApartScreen, HomeScreen, LobbyScreen, OpenedScreen, PasteScreen, SetupScreen } from './start';
import type { ScreenProps } from './ui';

const SCREENS: Record<View, ComponentType<ScreenProps>> = {
  home: HomeScreen, apart: ApartScreen, setup: SetupScreen, lobby: LobbyScreen, paste: PasteScreen, opened: OpenedScreen,
  answer: AnswerScreen, pass: PassScreen, guess: GuessScreen, wait: WaitScreen, reveal: RevealScreen,
  sent: SentScreen, end: EndScreen,
};

/** The theme whose colours to show: the current question's, or the one last chosen. */
function look(s: State) {
  if (s.g && s.v !== 'end') {
    const { q } = s.g.rounds[s.g.i];
    return typeof q === 'number' ? question(q).theme : '';
  }
  return s.v === 'setup' || s.v === 'lobby' || s.v === 'end' ? s.look : GROUPS[s.group].look;
}

const browserStorage = () => {
  try { return window.localStorage; } catch { return null; }
};

export function Game() {
  const [game] = useState(() => new GameStore({
    connect: connectPeer,
    storage: typeof window === 'undefined' ? null : browserStorage(),
  }));
  const s = useSyncExternalStore(game.subscribe, game.getState, () => initialState);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    // Once followed, take the link out of the address so a reload does not start over.
    const clean = () => history.replaceState(null, '', location.pathname + location.search);
    game.boot(location.hash);
    if (location.hash) clean();
    const onHash = () => { if (location.hash && game.openLink(location.hash)) clean(); };
    const onVisible = () => { if (!document.hidden) game.wake(); };
    window.addEventListener('hashchange', onHash);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('hashchange', onHash);
      document.removeEventListener('visibilitychange', onVisible);
      game.dispose();
    };
  }, [game]);

  const mood = look(s);
  useEffect(() => { document.documentElement.dataset.mood = mood; }, [mood]);

  const { id, n } = s.focus;
  useEffect(() => {
    if (!n) return;
    if (id !== 'h2') { document.getElementById(id)?.focus(); return; }
    window.scrollTo(0, 0);
    panel.current?.querySelector('h2')?.focus({ preventScroll: true });
  }, [id, n]);

  const Screen = SCREENS[s.v];
  return (
    <div id="app" className={s.v === 'home' ? undefined : 'play'}>
      <Scene s={s} />
      <main id="panel" ref={panel}><Screen s={s} game={game} /></main>
    </div>
  );
}
