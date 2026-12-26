import { credit, totals } from '@/game/engine';
import { capital, mySeat } from '@/game/protocol';
import { GROUPS } from '@/game/modes';
import type { Seat, State } from '@/game/types';
import { Nut, type Mood } from './Nut';

const HEART = 'M25 44C-14 18 8-8 25 9 42-8 64 18 25 44Z';
const WIDTH = 'clamp(92px, 25%, 138px)';

const place = (seat: Seat, near: number) =>
  seat ? `calc(${97 - 47 * near}% - ${WIDTH} * ${1 - near})` : `calc(${3 + 47 * near}% - ${WIDTH} * ${near})`;

/** Where the two stand and how they feel, worked out from the game. */
function pose(s: State) {
  const { g, live, v } = s;
  let moods: [Mood, Mood] = ['open', 'open'];
  let near = 0.45, hop = false, points: [number, number] | null = null;
  const both = (m: Mood): [Mood, Mood] => [m, m];
  /** One mood for a seat, another for the one across. */
  const pair = (seat: Seat, a: Mood, b: Mood): [Mood, Mood] => (seat ? [b, a] : [a, b]);

  if (live && !g) {
    if (live.with) moods = both('joy');
    else near = 0;
  }
  if (g && v !== 'home' && v !== 'paste') {
    near = 0;
    if (g.mode !== 'send') ({ near, points } = totals(g.rounds));
    const r = g.rounds[g.i];
    if (v === 'answer') moods = pair(r.s, 'think', 'shut');
    if (v === 'pass') moods = pair(r.s, 'open', 'shut');
    if (v === 'wait') moods = pair(mySeat(s), 'wink', 'think');
    if (v === 'guess') moods = pair(r.s, 'wink', 'think');
    if (v === 'opened') moods = pair(r.s, 'wink', 'open');
    if (v === 'reveal') {
      const c = credit(r);
      if (c != null) { moods = both(c ? 'joy' : 'oops'); hop = c === 1; }
    }
    if (v === 'end') { moods = near > 0.3 ? both('joy') : ['open', 'wink']; hop = true; }
    if (v === 'sent') moods = both('wink');
  }
  return { moods, near, hop, points };
}

export function Scene({ s }: { s: State }) {
  const { moods, near, hop, points } = pose(s);
  const label = (i: Seat) => {
    const name = s.names[i] || (i ? capital(GROUPS[s.group].who) : 'You');
    // In a game from a code only the guesser scores.
    const scores = points && (s.g?.mode !== 'open' || i !== s.g.rounds[0].s);
    return scores ? `${name} · ${points[i]}` : name;
  };
  return (
    <section id="scene">
      <svg viewBox="0 0 800 500" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <circle cx="505" cy="205" r="46" fill="var(--sun)"/>
        <path d="M0 330Q170 210 370 320T800 270V500H0Z" fill="var(--hill)"/>
        <path d="M0 400Q210 290 450 390T800 350V500H0Z" fill="var(--hill2)"/>
        <g transform="translate(125 6)"><g fill="var(--hill2)"><path d="M150 330q-52-6-44-60 8-52 50-56 44 6 48 58 2 50-54 58Z"/><path transform="translate(-190 14)" d="M625 300q-44-4-38-50 6-46 42-50 38 6 42 52 0 44-46 48Z"/></g>
        <g fill="var(--hill)"><path d="M156 214q44 6 48 58 2 50-54 58 26-60 6-116Z"/><path transform="translate(-190 14)" d="M629 200q38 6 42 52 0 44-46 48 22-50 4-100Z"/></g>
        <path d="M150 260v110M436 254v110" stroke="#6b4022" strokeWidth="9" strokeLinecap="round"/></g>
      </svg>
      <h1>Kabisado</h1>
      <p className="tagline" lang="fil">Kilala mo ba talaga?</p>
      <svg className="branch" viewBox="0 0 800 74" preserveAspectRatio="none" aria-hidden="true"><path d="M0 24Q200 14 400 22T800 18V74H0Z" fill="#7a4726"/><path d="M0 24Q200 14 400 22T800 18V29Q600 34 400 32T0 35Z" fill="#b0713f"/></svg>
      {([0, 1] as const).map((i) => (
        <div key={`nut${i}`} className={hop ? 'nut hop' : 'nut'} style={{ left: place(i, near) }}><Nut seat={i} mood={moods[i]} /></div>
      ))}
      {([0, 1] as const).map((i) => <div key={`tag${i}`} className="tag" style={{ left: place(i, near) }}>{label(i)}</div>)}
      {s.v === 'end' && near > 0.55 && <svg className="heart" viewBox="0 0 50 46" aria-hidden="true"><path d={HEART} fill="#f2426f" /></svg>}
      {s.floating.map((h) => (
        <svg key={h.id} className="love" style={{ left: `calc(${place(h.seat, near)} + ${WIDTH} / 2 - 22px)` }} viewBox="0 0 50 46" aria-hidden="true">
          <path d={HEART} fill="#f2426f" stroke="#fff" strokeWidth="3" />
        </svg>
      ))}
    </section>
  );
}
