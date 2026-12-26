import { describe, expect, it } from 'vitest';
import { makeCode, makeCodeHash, readCode } from '@/game/codes';
import { credit, makeRounds, markSeen, pickQuestions, points, question, totals } from '@/game/engine';
import { GROUPS, THEMES } from '@/game/modes';
import { QUESTIONS } from '@/game/questions';
import type { GroupId, Question, Round } from '@/game/types';

const first = (type: string) => QUESTIONS.findIndex((q) => q[1] === type);
const round = (type: string, ans: Round['ans'], guess: Round['guess'], bet = 0, more: Partial<Round> = {}): Round =>
  ({ q: first(type), s: 0, ans, guess, bet, ...more });

describe('questions', () => {
  it('keeps positions that codes already in the wild depend on', () => {
    expect(QUESTIONS[0][2]).toBe('What fixes a bad day fastest?');
    expect(QUESTIONS[53][2]).toBe('Who said sorry last?');
    expect(QUESTIONS[185][2]).toBe('Who has the funnier laugh?');
  });
  it('are all well formed', () => {
    for (const [theme, type, text, options, talk] of QUESTIONS) {
      expect(THEMES).toHaveProperty(theme);
      expect(text && talk).toBeTruthy();
      if (type === 'pick') expect((options as string[]).length).toBeGreaterThan(1);
      if (type === 'scale') expect(options).toHaveLength(2);
    }
  });
});

describe('scoring', () => {
  it('pays by how sure the guesser was', () => {
    expect([0, 1, 2].map((bet) => points(round('pick', 1, 1, bet)))).toEqual([1, 2, 3]);
    expect([0, 1, 2].map((bet) => points(round('pick', 1, 2, bet)))).toEqual([0, -1, -2]);
  });
  it('gives half for a near miss on a scale', () => {
    expect([5, 6, 7, 8, 9].map((g) => credit(round('scale', 5, g)))).toEqual([1, 1, 0.5, 0.5, 0]);
    expect(points(round('scale', 5, 7, 2))).toBe(1);
  });
  it('waits for a judge on written answers and ignores skips', () => {
    expect(credit(round('text', 'a', 'b'))).toBeNull();
    expect(credit(round('text', 'a', 'b', 0, { judge: 0.5 }))).toBe(0.5);
    expect(credit(round('pick', 1, 1, 0, { skip: true }))).toBeNull();
  });
  it('never shows a total below zero, and scores votes for both', () => {
    expect(totals([round('pick', 1, 2, 2)]).points).toEqual([0, 0]);
    expect(totals([round('us', 1, 1)])).toMatchObject({ points: [1, 1], agreed: 1, votes: 1 });
  });
});

describe('choosing questions', () => {
  const pick = (n: number, group: GroupId, moods: string[], more = {}) =>
    pickQuestions(n, { group, moods, seen: [], mine: [], ...more });

  it('gives n different questions from the chosen themes', () => {
    for (let i = 0; i < 50; i++) {
      const qs = pick(12, 'jowa', ['romantic', 'deep']);
      expect(new Set(qs).size).toBe(12);
      expect(qs.every((q) => ['romantic', 'deep'].includes(question(q).theme))).toBe(true);
    }
  });
  it('never slips in Spicy or another mode’s themes, even when a theme runs out', () => {
    for (let i = 0; i < 50; i++) {
      for (const group of ['jowa', 'pamilya'] as const) {
        const themes = pick(20, group, [group === 'jowa' ? 'us' : 'sino']).map((q) => question(q).theme);
        expect(themes).not.toContain('spicy');
        expect(themes.every((t) => GROUPS[group].themes.includes(t))).toBe(true);
      }
    }
  });
  it('leaves out votes when playing apart', () => {
    for (let i = 0; i < 30; i++) expect(pick(8, 'jowa', ['us'], { noVotes: true }).some((q) => question(q).type === 'us')).toBe(false);
  });
  it('prefers new questions, then the ones played longest ago', () => {
    const memories = [...QUESTIONS.keys()].filter((x) => QUESTIONS[x][0] === 'memories');
    const seen = memories.slice(0, 4);
    expect(pick(8, 'jowa', ['memories'], { seen }).some((q) => seen.includes(q as number))).toBe(false);
    const again = pick(4, 'jowa', ['memories'], { seen: memories });
    expect(again).toContain(memories[0]);
    expect(markSeen([1, 2, 3], [1])).toEqual([2, 3, 1]);
  });
  it('mixes in the players’ own questions for this mode only', () => {
    const own = (g: GroupId): Question => ['mine', 'text', g, 0, '', g];
    const qs = pick(8, 'jowa', ['deep'], { mine: [own('jowa'), own('pamilya')] }).map((q) => question(q).text);
    expect(qs).toContain('jowa');
    expect(qs).not.toContain('pamilya');
  });
});

describe('codes', () => {
  const rounds = makeRounds([0, 8, 13, ['mine', 'pick', 'Ñino?', ['Oo', 'Hindi'], '']], () => 0);
  [2, 7, 'Sinigang 🍲', 1].forEach((a, i) => { rounds[i].ans = a; });

  it('survive the trip, as a code or a link, with text around them', () => {
    const code = makeCode(['Ana', 'Ben'], rounds, 'pamilya');
    for (const t of [code, `Here you go: ${code.slice(0, 30)}\n${code.slice(30)} hehe`, `https://x.y/#${makeCodeHash(['Ana', 'Ben'], rounds, 'pamilya')}`]) {
      expect(readCode(t)).toEqual({ names: ['Ana', 'Ben'], group: 'pamilya', rounds });
    }
  });
  it('are refused when broken, cut short or out of range', () => {
    const code = makeCode(['Ana', 'Ben'], rounds, 'jowa');
    const bad = (q: Round['q'], ans: Round['ans']) => makeCode(['A', 'B'], [{ q, s: 0, ans, guess: null, bet: 0 }], 'jowa');
    for (const t of ['', 'hello', code.slice(0, -20), bad(9999, 1), bad(0, 4), bad(0, 1.5), bad(0, 'x')]) expect(readCode(t)).toBeNull();
  });
});
