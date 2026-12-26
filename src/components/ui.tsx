'use client';
import { useState, type ReactNode } from 'react';
import type { GameStore } from '@/game/store';
import type { State } from '@/game/types';

export interface ScreenProps {
  s: State;
  game: GameStore;
}

/** A choice that stays pressed while it is selected. */
export function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return <button type="button" aria-pressed={on} onClick={onClick}>{children}</button>;
}

export const Title = ({ children }: { children: ReactNode }) => <h2 tabIndex={-1}>{children}</h2>;

export const Problem = ({ s }: { s: State }) => (s.msg ? <p className="err" role="alert">{s.msg}</p> : null);

export function Quit({ s, game, word = 'Quit' }: ScreenProps & { word?: string }) {
  return (
    <button type="button" className="plain" onClick={game.quit}>
      {s.quitArmed ? `Tap again to ${word.toLowerCase()}` : word}
    </button>
  );
}

export const Home = ({ game }: { game: GameStore }) => (
  <button type="button" className="plain" onClick={game.home}>Back to start</button>
);

/** The other player's name in a live game, or "your partner" until we know it. */
export function Status({ s, who }: { s: State; who: string }) {
  if (!s.live) return null;
  const name = s.names[s.live.host ? 1 : 0];
  const text = !s.live.with ? (s.live.host ? `Waiting for your ${who} to join` : 'Connecting')
    : s.online ? `${name} is here` : `${name} is away. The game waits for them.`;
  return <p className={s.online ? 'dot on' : 'dot'} role="status">{text}</p>;
}

/** Copying and sharing, with a line that says how it went. */
export function useCopy() {
  const [note, setNote] = useState('');
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setNote('Copied. Paste it in your chat.');
    } catch {
      setNote(`Copying is blocked here, so copy it by hand: ${text}`);
    }
  };
  /** The phone's own share sheet where there is one, otherwise copy. */
  const share = async (text: string, url: string) => {
    if (!navigator.share || !matchMedia('(pointer: coarse)').matches) return copy(`${text} ${url}`);
    try {
      await navigator.share({ text, url });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') await copy(`${text} ${url}`);
    }
  };
  return { note: <p role="status" className="muted">{note}</p>, copy, share };
}

export const pageLink = (hash: string) => `${location.href.split('#')[0]}#${hash}`;
