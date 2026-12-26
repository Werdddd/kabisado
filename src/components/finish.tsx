'use client';
import { makeCode, makeCodeHash } from '@/game/codes';
import { credit, other, question, totals } from '@/game/engine';
import { GROUPS } from '@/game/modes';
import type { Seat } from '@/game/types';
import { say } from './play';
import { Home, pageLink, Quit, Status, Title, useCopy, type ScreenProps } from './ui';

export function SentScreen({ s, game }: ScreenProps) {
  const { rounds } = s.g!;
  const me = rounds[0].s, them = s.names[other(me)];
  const { note, copy, share } = useCopy();
  const code = makeCode(s.names, rounds, s.group);
  return (
    <>
      <Title>Your answers are ready, {s.names[me]}</Title>
      <p>Send the link to {them}. It opens straight to your questions, with your answers tucked inside.</p>
      <button type="button" className="go"
        onClick={() => share(`Kilala mo ba talaga ako? Guess my answers, ${them}:`, pageLink(makeCodeHash(s.names, rounds, s.group)))}>
        Send the link
      </button>
      {note}
      <details>
        <summary>Link not working? Send a code</summary>
        <div className="stack">
          <p>{them} chooses “At different times”, then “I got a long code”, and pastes it in.</p>
          <textarea className="code" aria-label="Code" readOnly value={code} onFocus={(e) => e.target.select()} />
          <button type="button" onClick={() => copy(code)}>Copy code</button>
        </div>
      </details>
      <div><Home game={game} /></div>
    </>
  );
}

const headline = (near: number) =>
  near > 0.85 ? 'Kabisado!' : near > 0.55 ? 'You really get each other' : near > 0.3 ? 'Closer than when you started' : 'So much left to discover';

export function EndScreen({ s, game }: ScreenProps) {
  const { rounds, mode, stake } = s.g!, { names: n, live: L } = s;
  const t = totals(rounds);
  const { note, copy } = useCopy();
  const alone = mode === 'open';
  const players: Seat[] = alone ? [other(rounds[0].s)] : [0, 1];
  const winner = t.points[0] === t.points[1] ? null : t.points[1] > t.points[0] ? 1 : 0;
  const misses = rounds.filter((r) => (credit(r) ?? 1) < 1 && question(r.q).type !== 'us');
  const guessed = rounds.some((r) => credit(r) != null);
  const know = (i: Seat) => (t.know[i] == null ? '' : `, ${t.know[i]}% right about ${n[other(i)]}`);
  const result = ['Kabisado', ...players.map((i) => `${n[i]}: ${t.points[i]} points${know(i)}`)].join('\n');
  return (
    <>
      <Title>{headline(t.near)}</Title>
      <div className="two">
        {players.map((i) => (
          <div key={i}><h3>{n[i]}</h3><div className="pts">{t.points[i]}</div><p className="muted">points{know(i)}</p></div>
        ))}
      </div>
      {t.votes > 0 && <p>You agreed on {t.agreed} of {t.votes} “which of us” votes.</p>}
      {!alone && stake && (
        <div className="talk"><h3>{winner == null ? 'It’s a tie. Share the prize' : `${n[winner]} wins`}</h3><p>{stake}</p></div>
      )}
      {misses.length > 0 ? (
        <section className="stack">
          <h3>Worth remembering</h3>
          <ul className="learn">
            {misses.map((r, i) => <li key={i}>{question(r.q).text}<br /><b>{n[r.s]}: {say(s, r, r.ans)}</b></li>)}
          </ul>
        </section>
      ) : guessed && <p>Not a single miss. Add your own questions to make it harder.</p>}
      {alone ? <button type="button" className="go" onClick={game.reply}>Answer some for {n[other(players[0])]}</button>
        : L && !L.host ? <p className="note">{n[0]} can start another round. Stay here to join it.</p>
          : <button type="button" className="go" onClick={game.again}>Play again with new questions</button>}
      <div className="row">
        <button type="button" onClick={() => copy(result)}>Copy result</button>
        {L?.host && <button type="button" onClick={game.lobby}>Change themes</button>}
        {L ? <Quit s={s} game={game} word="Leave" /> : <Home game={game} />}
      </div>
      {note}
      <Status s={s} who={GROUPS[s.group].who} />
    </>
  );
}
