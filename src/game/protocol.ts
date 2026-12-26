import { alternate, isAnswer, isQuestion, makeRounds, question } from './engine';
import { BETS, GROUPS, isGroup, isTheme } from './modes';
import type { GroupId, Judgement, Live, QuestionRef, Seat, State } from './types';

/* Live play: each device keeps sending its own small state, and each works out the game from both.
   Messages can be lost, repeated or late without harm. */

/** A round as sent: 0 for "locked in, answer hidden", [null] for skipped, else the move itself. */
type SentMove = 0 | [null] | [answer: string | number, bet?: number, judge?: number];

export interface Message {
  id: string;
  /** 1 for the host. */
  role: 0 | 1;
  n: string;
  h: number;
  ok: number;
  g: number;
  r: number;
  a: Record<string, SentMove>;
  // From the host only:
  with?: string | null;
  gr?: GroupId;
  m?: string[];
  stake?: string;
  s?: Seat;
  q?: QuestionRef[];
}

export const newLive = (host: boolean, code: string, id: string): Live => ({
  host, code, id, with: null, g: 0, r: 0, or: 0, moves: {}, locked: {},
  hearts: 0, theirHearts: null, ok: 0, theirOk: 0, moods: [],
});

export const mySeat = (s: State): Seat => (s.live?.host === false ? 1 : 0);

/** Switch to another mode, with its own themes and prizes. */
export function setGroup(s: State, group: unknown) {
  if (!isGroup(group) || group === s.group) return;
  s.group = group;
  s.moods = [...GROUPS[group].start];
  s.stake = GROUPS[group].stakes[0];
  s.ask = false;
}

/** What to send. An answer only goes out once the other player has locked theirs in too. */
export function outgoing(s: State): Message | null {
  const { live: L, g } = s;
  if (!L) return null;
  const a: Message['a'] = {};
  if (g) {
    for (const [k, move] of Object.entries(L.moves)) {
      if (+k < g.i - 2) continue;
      a[k] = move[0] === null ? [null] : L.locked[+k] ? (move as SentMove) : 0;
    }
  }
  const o: Message = { id: L.id, role: L.host ? 1 : 0, n: s.names[mySeat(s)], h: L.hearts, ok: L.ok, g: L.g, r: L.r, a };
  if (L.host) {
    Object.assign(o, { with: L.with, gr: s.group, m: s.moods, stake: s.stake.slice(0, 60) });
    if (g) Object.assign(o, { s: g.rounds[0].s, q: g.rounds.map((x) => x.q) });
  }
  return o;
}

export function resetRounds(L: Live, game: number) {
  Object.assign(L, { g: game, r: 0, or: 0, moves: {}, locked: {} });
}

export type Heard = 'ignored' | 'full' | 'ok';

/** Take in a message from the other device. It is not trusted, so everything is checked. */
export function incoming(s: State, data: unknown): Heard {
  const L = s.live, o = data as Partial<Message> | null;
  if (!L || !o || typeof o !== 'object' || typeof o.id !== 'string' || typeof o.n !== 'string') return 'ignored';
  if (!!o.role === L.host) return 'ignored';

  if (L.host) {
    L.with ??= o.id;
    if (o.id !== L.with) return 'ignored';
    L.theirOk = Number(o.ok) || 0;
  } else {
    if (!o.with) return 'ignored';
    if (o.with !== L.id) return 'full';
    L.with = o.id;
    setGroup(s, o.gr);
    L.moods = Array.isArray(o.m) ? o.m.filter(isTheme) : [];
    if (!o.q) {
      if (s.g) { s.g = null; resetRounds(L, 0); }
    } else if (o.g !== L.g && typeof o.g === 'number' && Array.isArray(o.q) && o.q.length > 0 && o.q.length <= 40 && o.q.every(isQuestion)) {
      resetRounds(L, o.g);
      s.g = { mode: 'live', i: 0, stake: String(o.stake ?? '').slice(0, 60), rounds: makeRounds(o.q, alternate(o.s ? 1 : 0)) };
    }
  }

  const me = mySeat(s);
  s.names[me ? 0 : 1] = o.n.slice(0, 16) || capital(GROUPS[s.group].who);
  if (s.g && o.g === L.g) {
    L.or = Number(o.r) || 0;
    for (const [k, move] of Object.entries(o.a ?? {})) {
      const round = s.g.rounds[+k];
      if (!round) continue;
      if (move === 0) { L.locked[+k] = true; continue; }
      if (!Array.isArray(move)) continue;
      const [value, bet, judge] = move;
      if (value === null) { round.skip = true; continue; }
      if (!isAnswer(round.q, value)) continue;
      L.locked[+k] = true;
      const v = typeof value === 'string' ? value.slice(0, 120) : value;
      if (round.s === me) {
        round.guess = v;
        round.bet = typeof bet === 'number' && BETS[bet] ? bet : 0;
      } else {
        round.ans = v;
        if (question(round.q).type === 'text' && [0, 0.5, 1].includes(judge as number)) round.judge = judge as Judgement;
      }
    }
  }
  return 'ok';
}

/** Move on as far as both players allow, and say which screen that puts us on. */
export function advance(s: State): State['v'] {
  const { live: L, g } = s;
  if (!L) return s.v;
  if (!g) return s.v === 'setup' ? 'setup' : 'lobby';
  for (;;) {
    if (L.r <= g.i || L.or <= g.i) break;
    if (g.i + 1 >= g.rounds.length) return 'end';
    g.i++;
  }
  const r = g.rounds[g.i];
  if (r.skip || (r.ans != null && r.guess != null)) return 'reveal';
  if (L.moves[g.i]) return 'wait';
  return r.s === mySeat(s) ? 'answer' : 'guess';
}

export const canStart = (s: State) =>
  !!s.live?.with && (s.live.theirOk === 2 || (s.live.theirOk === 1 && !s.moods.includes('spicy')));

export const capital = (t: string) => t[0].toUpperCase() + t.slice(1);
