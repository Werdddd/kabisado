import { BETS, GROUPS } from './modes';
import { QUESTIONS } from './questions';
import type { Answer, GroupId, Question, QuestionRef, QuestionType, Round, Seat } from './types';

export const resolve = (ref: QuestionRef): Question => (typeof ref === 'number' ? QUESTIONS[ref] : ref);

export function question(ref: QuestionRef) {
  const [theme, type, text, options, talk] = resolve(ref);
  return { theme, type, text, options: options || [], talk: typeof talk === 'string' ? talk : '' };
}

export const other = (seat: Seat): Seat => (seat ? 0 : 1);

/* ---------- checking what came from outside ---------- */

/** True for a question we can show, whether it is one of ours or written by a player. */
export function isQuestion(x: unknown): x is QuestionRef {
  if (typeof x === 'number') return Object.hasOwn(QUESTIONS, x);
  if (!Array.isArray(x) || typeof x[2] !== 'string') return false;
  if (x[1] === 'text') return true;
  return x[1] === 'pick' && Array.isArray(x[3]) && x[3].length > 1 && x[3].every((o) => typeof o === 'string');
}

export function isAnswer(ref: QuestionRef, a: unknown): a is Answer {
  const { type, options } = question(ref);
  if (type === 'text') return typeof a === 'string';
  const max = type === 'scale' ? 10 : type === 'us' ? 1 : options.length - 1;
  return typeof a === 'number' && Number.isInteger(a) && a >= 0 && a <= max;
}

/* ---------- scoring, always worked out from the rounds ---------- */

/** How right the guess was: 1, 0.5 or 0. Null while undecided or skipped. */
export function credit(r: Round): number | null {
  if (r.skip || r.guess == null || r.ans == null) return null;
  const { type } = question(r.q);
  if (type === 'text') return r.judge ?? null;
  if (type === 'scale') {
    const off = Math.abs(Number(r.ans) - Number(r.guess));
    return off < 2 ? 1 : off < 4 ? 0.5 : 0;
  }
  return r.ans === r.guess ? 1 : 0;
}

export function points(r: Round): number {
  const c = credit(r);
  if (c == null) return 0;
  if (question(r.q).type === 'us') return c;
  return c === 1 ? BETS[r.bet].win : c ? 1 : BETS[r.bet].lose;
}

export interface Totals {
  points: [number, number];
  /** Percent each player got right about the other, or null if they never guessed. */
  know: [number | null, number | null];
  /** "Which of us" votes they agreed on, and how many there were. */
  agreed: number;
  votes: number;
  /** 0 is far apart on the branch, 1 is together. */
  near: number;
}

export function totals(rounds: readonly Round[]): Totals {
  const p = [0, 0], right = [0, 0], guesses = [0, 0];
  let agreed = 0, votes = 0;
  for (const r of rounds) {
    const c = credit(r);
    if (c == null) continue;
    if (question(r.q).type === 'us') {
      p[0] += c; p[1] += c; agreed += c; votes++;
    } else {
      const w = other(r.s);
      p[w] += points(r); right[w] += c; guesses[w]++;
    }
  }
  const pts: [number, number] = [Math.max(0, p[0]), Math.max(0, p[1])];
  const know = (i: Seat) => (guesses[i] ? Math.round((100 * right[i]) / guesses[i]) : null);
  const near = rounds.length ? Math.min(1, (pts[0] + pts[1]) / (rounds.length * 1.7)) : 0;
  return { points: pts, know: [know(0), know(1)], agreed, votes, near };
}

/* ---------- choosing questions ---------- */

export function shuffle<T>(items: Iterable<T>): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const isVote = (theme: string) => theme === 'us' || theme === 'sino';

export interface PickOptions {
  group: GroupId;
  moods: readonly string[];
  /** Questions already played, oldest first. */
  seen: readonly number[];
  mine: readonly Question[];
  /** Leave out "which of us" votes, which need both people there. */
  noVotes?: boolean;
}

/** Themes chosen in the lobby that this kind of game can really use. */
function usableMoods({ group, moods, noVotes }: PickOptions): string[] {
  const { themes } = GROUPS[group];
  const chosen = moods.filter((m) => themes.includes(m) && !(noVotes && isVote(m)));
  return chosen.length ? chosen : themes.filter((m) => m !== 'spicy' && !isVote(m));
}

/**
 * Pick n questions. They come in pairs of one type, so both players get the same mix. New questions
 * go first, then those played longest ago. Spicy is never used unless it was chosen.
 */
export function pickQuestions(n: number, o: PickOptions): QuestionRef[] {
  const moods = usableMoods(o);
  const { themes } = GROUPS[o.group];
  const age = new Map(o.seen.map((x, i) => [x, i]));
  // sort() is stable, so unseen questions (all -1) keep their shuffled order.
  const pool = shuffle(QUESTIONS.keys())
    .filter((x) => {
      const [theme, type] = QUESTIONS[x];
      return themes.includes(theme) && (theme !== 'spicy' || moods.includes('spicy')) && !(o.noVotes && type === 'us');
    })
    .sort((a, b) => (age.get(a) ?? -1) - (age.get(b) ?? -1));

  const take = (type: QuestionType) => {
    const inMood = (x: number) => moods.includes(QUESTIONS[x][0]);
    const ofType = (x: number) => QUESTIONS[x][1] === type;
    const fresh = (x: number) => !age.has(x);
    const tries = [
      (x: number) => inMood(x) && ofType(x) && fresh(x),
      (x: number) => inMood(x) && fresh(x),
      (x: number) => inMood(x) && ofType(x),
      inMood,
      () => true,
    ];
    for (const ok of tries) {
      const at = pool.findIndex(ok);
      if (at >= 0) return pool.splice(at, 1)[0];
    }
    throw new Error('Not enough questions for this mode');
  };

  const cycle = (['pick', 'scale', 'us', 'text', 'pick', 'scale'] as const).filter((t) => t !== 'us' || moods.some(isVote));
  const out: QuestionRef[] = [];
  for (let i = 0; out.length < n; i++) out.push(take(cycle[i % cycle.length]), take(cycle[i % cycle.length]));

  // The players' own questions replace up to half, never a vote.
  const slots = shuffle(out.keys()).filter((i) => question(out[i]).type !== 'us').slice(0, Math.ceil(n / 2));
  const own = shuffle(o.mine.filter((c) => (c[5] ?? 'jowa') === o.group));
  own.slice(0, slots.length).forEach((c, i) => { out[slots[i]] = c; });
  return out;
}

/** Another question to use in place of one in this game. */
export function replacement(rounds: readonly Round[], i: number, o: PickOptions): number | undefined {
  const used = new Set(rounds.map((r) => r.q));
  const vote = question(rounds[i].q).type === 'us';
  const all = shuffle(QUESTIONS.keys()).filter(
    (x) => GROUPS[o.group].themes.includes(QUESTIONS[x][0]) && !used.has(x) && (QUESTIONS[x][1] === 'us') === vote,
  );
  const inMood = all.filter((x) => o.moods.includes(QUESTIONS[x][0]));
  return inMood.find((x) => !o.seen.includes(x)) ?? inMood[0] ?? all.find((x) => QUESTIONS[x][0] !== 'spicy');
}

/** Move these to the "most recently played" end. */
export function markSeen(seen: readonly number[], refs: readonly QuestionRef[]): number[] {
  const now = refs.filter((x) => typeof x === 'number');
  return [...seen.filter((x) => !now.includes(x)), ...now];
}

export const makeRounds = (refs: readonly QuestionRef[], seat: (i: number) => Seat): Round[] =>
  refs.map((q, i) => ({ q, s: seat(i), ans: null, guess: null, bet: 0 }));

export const alternate = (first: Seat) => (i: number) => ((first + i) % 2) as Seat;
