import { isAnswer, isQuestion } from './engine';
import { isGroup } from './modes';
import type { GroupId, QuestionRef, Round, Seat } from './types';

/* Codes for playing apart: names, who answered, the questions and the answers. The format is the
   same as in the first version of the game, so codes people already sent still open. */

const encode = (value: unknown) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value))))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const decode = (text: string): unknown =>
  JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));

const payload = (names: readonly string[], rounds: readonly Round[], group: GroupId) =>
  encode([names, rounds[0].s, rounds.map((r) => [r.q, r.ans]), group]);

export const makeCode = (...a: Parameters<typeof payload>) => `NUT.${payload(...a)}.`;

/** The part after # in a link that opens the code by itself. */
export const makeCodeHash = (...a: Parameters<typeof payload>) => `play=${payload(...a)}`;

export interface OpenedCode {
  names: [string, string];
  group: GroupId;
  rounds: Round[];
}

/** Reads a code or a link out of whatever was pasted. Null if it is broken or cut short. */
export function readCode(text: string): OpenedCode | null {
  try {
    const m = text.replace(/\s/g, '').match(/NUT\.([\w-]+)\.|play=([\w-]+)/);
    if (!m) return null;
    const data = decode(m[1] ?? m[2]);
    if (!Array.isArray(data)) return null;
    const [names, seat, items, group] = data;
    if (!Array.isArray(names) || names.length !== 2 || !names.every((x) => typeof x === 'string')) return null;
    if (seat !== 0 && seat !== 1) return null;
    if (!Array.isArray(items) || !items.length || items.length > 40) return null;
    const rounds: Round[] = [];
    for (const item of items) {
      if (!Array.isArray(item)) return null;
      const [q, ans] = item as [QuestionRef, unknown];
      if (!isQuestion(q) || !isAnswer(q, ans)) return null;
      rounds.push({ q, s: seat as Seat, ans, guess: null, bet: 0 });
    }
    return {
      names: [names[0].slice(0, 16), names[1].slice(0, 16)],
      group: isGroup(group) ? group : 'jowa',
      rounds,
    };
  } catch {
    return null;
  }
}

/* Join codes for live play. No I, O, 0 or 1, which look alike. */
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const randomCode = (n: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => ABC[b % ABC.length]).join('');
export const cleanCode = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const isJoinCode = (text: string) => /^[A-Z2-9]{5}$/.test(text);
