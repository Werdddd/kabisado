import { cleanCode, isJoinCode, randomCode, readCode } from './codes';
import { alternate, isAnswer, isQuestion, makeRounds, markSeen, other, pickQuestions, question, replacement } from './engine';
import { APART_LENGTH, GROUPS, isGroup, LENGTHS } from './modes';
import type { Connect, Failure, Net } from './net';
import { advance, canStart, incoming, mySeat, newLive, outgoing, resetRounds, setGroup } from './protocol';
import type { Answer, Game, GroupId, Judgement, Question, QuestionRef, Saved, Seat, State, View } from './types';

/** Same key as the first version, so names, questions and progress carry over. */
const KEY = 'know-me-1';
const JOIN_TIMEOUT = 20000;

const WHY: Record<Failure | 'full', string> = {
  missing: 'No game found with that code. Check the letters, and that the other player still has the game open.',
  offline: 'Couldn’t reach the game service. Check your connection and try again.',
  full: 'That game already has two players.',
};

const freshSaved = (): Saved => ({
  v: 'home', names: ['', ''], group: 'jowa', moods: [...GROUPS.jowa.start], len: 12, first: 0,
  stake: GROUPS.jowa.stakes[0], mine: [], seen: [], g: null, open: false, kind: 'live', live: null,
  adult: false, look: '', code: '', draft: null, bet: 0,
});
const transient = () => ({ msg: '', ask: false, quitArmed: false, online: false, focus: { id: '', n: 0 }, floating: [] });

export const initialState: State = { ...freshSaved(), ...transient() };

const NEEDS_GAME: View[] = ['answer', 'pass', 'guess', 'wait', 'reveal', 'sent', 'opened', 'end'];
const VIEWS: View[] = ['home', 'apart', 'setup', 'lobby', 'paste', ...NEEDS_GAME];

const strings = (x: unknown): x is string[] => Array.isArray(x) && x.every((t) => typeof t === 'string');

function goodGame(g: Game | null): boolean {
  return !!g && Array.isArray(g.rounds) && g.rounds.length > 0 && !!g.rounds[g.i]
    && g.rounds.every((r) => isQuestion(r.q)
      && (r.ans == null || isAnswer(r.q, r.ans)) && (r.guess == null || isAnswer(r.q, r.guess)));
}

/** Bring back a saved state, dropping anything that no longer makes sense. */
export function restore(raw: string | null): Saved {
  const base = freshSaved();
  let old: Partial<Saved> | null = null;
  try { old = JSON.parse(raw ?? 'null'); } catch { /* start fresh */ }
  if (!old || typeof old !== 'object' || !strings(old.names) || old.names.length !== 2) return base;
  const s: Saved = { ...base };
  for (const k of Object.keys(base) as (keyof Saved)[]) if (old[k] !== undefined) Object.assign(s, { [k]: old[k] });

  if (!isGroup(s.group)) s.group = 'jowa';
  s.moods = strings(s.moods) ? s.moods.filter((m) => GROUPS[s.group].themes.includes(m)) : [];
  if (!s.moods.length) s.moods = [...GROUPS[s.group].start];
  if (!LENGTHS.includes(s.len)) s.len = 12;
  s.first = s.first ? 1 : 0;
  s.stake = String(s.stake);
  s.mine = Array.isArray(s.mine) ? s.mine.filter((q) => typeof q !== 'number' && isQuestion(q)) : [];
  s.seen = Array.isArray(s.seen) ? s.seen.filter((x) => typeof x === 'number' && isQuestion(x)) : [];
  // Live games from the first version were kept differently and cannot be rejoined.
  if (s.live && !(s.live.moves && s.live.locked)) {
    if (!s.live.host) s.names = [s.names[1], s.names[0]];
    s.live = null;
    s.g = null;
  }
  if (!goodGame(s.g) || (s.g?.mode === 'live' && !s.live)) s.g = null;
  if (!VIEWS.includes(s.v) || (NEEDS_GAME.includes(s.v) && !s.g) || (s.v === 'lobby' && !s.live)) s.v = 'home';
  return s;
}

export interface GameStoreOptions {
  connect: Connect;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
}

export class GameStore {
  private state: State = initialState;
  private listeners = new Set<() => void>();
  private net: Net | null = null;
  /** Goes up with each connection, so leftovers from an older one are ignored. */
  private attempt = 0;
  private sent = '';
  private joinTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private o: GameStoreOptions) {}

  getState = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };

  /** Every change goes through here: edit a copy, save it, tell the other phone, redraw. */
  private update(change: (s: State) => void) {
    const next = structuredClone(this.state);
    change(next);
    this.state = next;
    const { msg, ask, quitArmed, online, focus, floating, ...saved } = next;
    void [msg, ask, quitArmed, online, focus, floating];
    try { this.o.storage?.setItem(KEY, JSON.stringify(saved)); } catch { /* private window or full */ }
    this.publish();
    for (const fn of this.listeners) fn();
  }

  private publish() {
    if (!this.net) return;
    const message = outgoing(this.state);
    const text = JSON.stringify(message);
    if (!message || text === this.sent) return;
    this.sent = text;
    this.net.set(message);
  }

  private go(s: State, v: View) {
    Object.assign(s, { v, msg: '', quitArmed: false, ask: false, draft: null, bet: 0 });
    this.focusOn(s, 'h2');
  }

  private focusOn(s: State, id: string) {
    s.focus = { id, n: s.focus.n + 1 };
  }

  private fail(s: State, msg: string, field: string) {
    s.msg = msg;
    this.focusOn(s, field);
  }

  /* ---------- starting up ---------- */

  boot(hash = '') {
    let raw: string | null = null;
    try { raw = this.o.storage?.getItem(KEY) ?? null; } catch { /* storage is blocked */ }
    this.update((s) => { Object.assign(s, restore(raw)); });
    this.openLink(hash);
    if (this.state.live) void this.connect();
  }

  /** Follow what came after # in the address. Returns true if it meant something to us. */
  openLink(hash: string): boolean {
    const text = hash.replace(/^#/, '');
    if (text.startsWith('play=')) {
      this.disconnect();
      this.update((s) => {
        this.leave(s);
        if (!this.loadCode(s, text)) {
          this.go(s, 'home');
          s.msg = 'That link didn’t work. It may have been cut short, so ask for it again.';
        }
      });
      return true;
    }
    const code = text.toUpperCase();
    if (!isJoinCode(code)) return false;
    if (this.state.live?.code !== code) {
      this.disconnect();
      this.update((s) => { this.leave(s); this.go(s, 'home'); s.code = code; });
    }
    return true;
  }

  /** Phones cut the connection of a page in the background, so check again on return. */
  wake() {
    if (this.state.live && this.net && !this.state.online) void this.connect();
  }

  dispose() {
    this.disconnect();
  }

  /* ---------- live connection ---------- */

  private async connect() {
    const L = this.state.live;
    if (!L) return;
    this.disconnect();
    const n = this.attempt;
    const current = () => n === this.attempt;
    const fail = (why: Failure | 'full') => { if (current()) this.lose(WHY[why]); };
    if (!L.host && !L.with) {
      this.joinTimer = setTimeout(() => { if (current() && !this.state.live?.with) fail('missing'); }, JOIN_TIMEOUT);
    }
    try {
      const net = await this.o.connect({
        code: L.code,
        host: L.host,
        joined: () => !!this.state.live?.with,
        onMessage: (data) => current() && this.hear(data),
        onOnline: (online) => {
          if (current() && online !== this.state.online) this.update((s) => { s.online = online; });
        },
        onFail: fail,
      });
      if (!current()) { net.close(); return; }
      this.net = net;
      this.publish();
    } catch {
      fail('offline');
    }
  }

  private disconnect() {
    this.attempt++;
    clearTimeout(this.joinTimer);
    this.net?.close();
    this.net = null;
    this.sent = '';
  }

  /** Forget the current game. A live guest sits second, but is "you" everywhere else. */
  private leave(s: State) {
    if (s.live?.host === false) s.names = [s.names[1], s.names[0]];
    s.g = null;
    s.live = null;
    s.online = false;
  }

  private lose(msg: string) {
    this.disconnect();
    this.update((s) => { this.leave(s); this.go(s, 'home'); s.msg = msg; });
  }

  private hear(data: unknown): boolean {
    let heard = 'ignored';
    const next = structuredClone(this.state);
    heard = incoming(next, data);
    if (heard === 'full') this.lose(WHY.full);
    if (heard !== 'ok') return false;
    const L = next.live!;
    const hearts = Number((data as { h?: unknown }).h) || 0;
    const loved = L.theirHearts != null && hearts > L.theirHearts;
    L.theirHearts = hearts;
    next.online = true;
    this.step(next, this.state.live!.g !== L.g);
    // The beat repeats the same message every few seconds. Do not redraw for it.
    if (JSON.stringify(next) !== JSON.stringify(this.state)) this.update((s) => { Object.assign(s, next); });
    if (loved) this.float(other(mySeat(next)));
    return true;
  }

  private step(s: State, newGame = false) {
    const before = s.g?.i;
    const v = advance(s);
    if (newGame || v !== s.v || before !== s.g?.i) this.go(s, v);
  }

  private float(seat: Seat) {
    const id = Date.now() + Math.random();
    this.update((s) => { s.floating.push({ id, seat }); });
    setTimeout(() => this.update((s) => { s.floating = s.floating.filter((h) => h.id !== id); }), 1600);
  }

  /* ---------- making a game ---------- */

  private pick(s: State, n: number, noVotes = false): QuestionRef[] {
    return pickQuestions(n, { group: s.group, moods: s.moods, seen: s.seen, mine: s.mine, noVotes });
  }

  private startGame(s: State, mode: 'here' | 'send') {
    s.names = [s.names[0].trim(), s.names[1].trim()];
    if (!s.names[0] || !s.names[1]) {
      if (s.v !== 'setup') { s.kind = mode; this.go(s, 'setup'); }
      this.fail(s, 'Add both names first.', s.names[0] ? 'n1' : 'n0');
      return;
    }
    const send = mode === 'send';
    const refs = this.pick(s, send ? APART_LENGTH : s.len, send);
    s.seen = markSeen(s.seen, refs);
    s.g = { mode, i: 0, stake: s.stake.trim(), rounds: makeRounds(refs, send ? () => s.first : alternate(s.first)) };
    this.go(s, 'answer');
  }

  private startLive(s: State) {
    const refs = this.pick(s, s.len);
    s.seen = markSeen(s.seen, refs);
    resetRounds(s.live!, Math.max(Date.now(), s.live!.g + 1));
    s.g = { mode: 'live', i: 0, stake: s.stake.trim(), rounds: makeRounds(refs, alternate(s.first)) };
    this.step(s, true);
  }

  private loadCode(s: State, text: string): boolean {
    const code = readCode(text);
    if (!code) return false;
    setGroup(s, code.group);
    // Whoever opens a code is the one guessing. Seat them first, like in every other game they start.
    const flip = code.rounds[0].s === 0;
    s.names = flip ? [code.names[1], code.names[0]] : code.names;
    s.g = {
      mode: 'open', i: 0, stake: '',
      rounds: code.rounds.map((r) => ({ ...r, s: 1, ans: flip && question(r.q).type === 'us' ? 1 - Number(r.ans) : r.ans })),
    };
    this.go(s, 'opened');
    return true;
  }

  /* ---------- what the screens can do ---------- */

  home = () => {
    this.disconnect();
    this.update((s) => { this.leave(s); s.code = ''; this.go(s, 'home'); });
  };

  quit = () => {
    if (this.state.quitArmed) this.home();
    else this.update((s) => { s.quitArmed = true; });
  };

  show = (v: 'apart' | 'paste') => this.update((s) => this.go(s, v));

  setName = (i: Seat, name: string) => this.update((s) => { s.names[i] = name; s.msg = ''; });
  setCode = (code: string) => this.update((s) => { s.code = code.toUpperCase(); s.msg = ''; });
  setGroup = (group: GroupId) => this.update((s) => setGroup(s, group));
  setLength = (len: number) => this.update((s) => { s.len = len; });
  setFirst = (first: Seat) => this.update((s) => { s.first = first; });
  setStake = (stake: string) => this.update((s) => { s.stake = stake; });
  setOwnOpen = (open: boolean) => { if (open !== this.state.open) this.update((s) => { s.open = open; }); };

  toggleMood = (mood: string) => this.update((s) => {
    const on = !s.moods.includes(mood);
    if (mood === 'spicy' && on && !s.adult) { s.ask = true; s.look = mood; return; }
    s.moods = on ? [...s.moods, mood] : s.moods.filter((m) => m !== mood);
    if (!s.moods.length) s.moods = [mood === 'spicy' ? 'romantic' : mood];
    s.look = on ? mood : s.moods.at(-1)!;
    s.ask = false;
  });

  confirmAdult = (yes: boolean) => this.update((s) => {
    s.ask = false;
    if (yes) {
      s.adult = true;
      if (!s.moods.includes('spicy')) s.moods.push('spicy');
    }
    s.look = yes ? 'spicy' : s.moods.at(-1)!;
  });

  addQuestion = (text: string, choices: string): boolean => {
    const t = text.trim();
    if (!t) return false;
    const options = choices.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 6);
    const pick = options.length > 1;
    const q: Question = ['mine', pick ? 'pick' : 'text', t, pick ? options : 0, 'Tell the story behind that answer.', this.state.group];
    this.update((s) => { s.mine.push(q); s.open = true; });
    return true;
  };
  removeQuestion = (i: number) => this.update((s) => { s.mine.splice(i, 1); });

  /** Go to the setup screen for one of the ways to play. */
  setup = (kind: Saved['kind']) => this.update((s) => {
    if (kind === 'live') {
      s.names[0] = s.names[0].trim();
      if (!s.names[0]) { this.fail(s, 'Add your name first.', 'n0'); return; }
    }
    s.kind = kind;
    if (kind !== 'here') s.first = 0;
    s.look = (kind === 'send' ? s.moods.find((m) => m !== 'us' && m !== 'sino') : s.moods[0]) ?? '';
    this.go(s, 'setup');
  });

  start = () => {
    const { kind, live } = this.state;
    if (kind !== 'live') { this.update((s) => this.startGame(s, kind)); return; }
    this.update((s) => {
      if (!s.live) { s.live = newLive(true, randomCode(5), randomCode(8)); s.g = null; }
      this.go(s, 'lobby');
    });
    if (!live) void this.connect();
  };

  join = () => {
    let ok = false;
    this.update((s) => {
      const code = cleanCode(s.code), name = s.names[0].trim();
      if (!name) { this.fail(s, 'Add your name first.', 'n0'); return; }
      if (code.length !== 5) { this.fail(s, 'The code has 5 letters and numbers.', 'jc'); return; }
      ok = true;
      Object.assign(s, { g: null, names: ['', name], code, look: '', live: newLive(false, code, randomCode(8)) });
      this.go(s, 'lobby');
    });
    if (ok) void this.connect();
  };

  ready = () => this.update((s) => { if (s.live) s.live.ok = s.live.moods.includes('spicy') ? 2 : 1; });
  begin = () => { if (canStart(this.state)) this.update((s) => this.startLive(s)); };
  lobby = () => this.update((s) => { if (!s.live) return; s.g = null; resetRounds(s.live, 0); this.go(s, 'lobby'); });
  sendHeart = () => {
    this.update((s) => { if (s.live) s.live.hearts++; });
    this.float(mySeat(this.state));
  };

  openCode = (text: string) => this.update((s) => {
    if (!this.loadCode(s, text)) this.fail(s, 'That code didn’t work. Copy the whole message again, from NUT to the last dot.', 'in');
  });

  setDraft = (draft: Answer) => this.update((s) => { s.draft = draft; });
  setBet = (bet: number) => this.update((s) => { s.bet = bet; });

  /** Swap this question for another, while the answer is still open. */
  swap = () => this.update((s) => {
    const g = s.g!;
    const x = replacement(g.rounds, g.i, { group: s.group, moods: s.moods, seen: s.seen, mine: [] });
    if (x != null) { g.rounds[g.i].q = x; s.seen = markSeen(s.seen, [x]); }
    this.go(s, 'answer');
  });

  skip = () => this.update((s) => {
    const g = s.g!;
    g.rounds[g.i].skip = true;
    if (s.live) { s.live.moves[g.i] = [null]; this.step(s); } else this.go(s, 'reveal');
  });

  lock = () => {
    if (!isReady(this.state)) return;
    this.update((s) => {
      const g = s.g!, r = g.rounds[g.i], { type } = question(r.q);
      const value = type === 'scale' ? s.draft ?? 5 : type === 'text' ? String(s.draft).trim() : s.draft!;
      const answering = s.v === 'answer';
      if (answering) r.ans = value;
      else { r.guess = value; r.bet = s.bet; }
      if (s.live) { s.live.moves[g.i] = [value, s.bet]; this.step(s); return; }
      if (!answering) this.go(s, 'reveal');
      else if (g.mode === 'here') this.go(s, 'pass');
      else if (g.i + 1 < g.rounds.length) { g.i++; this.go(s, 'answer'); } else this.go(s, 'sent');
    });
  };

  take = () => this.update((s) => this.go(s, 'guess'));

  judge = (value: Judgement) => this.update((s) => {
    const g = s.g!;
    g.rounds[g.i].judge = value;
    if (s.live) s.live.moves[g.i][2] = value;
  });

  next = () => this.update((s) => {
    const g = s.g!;
    if (s.live) { s.live.r = g.i + 1; this.step(s); return; }
    if (g.i + 1 >= g.rounds.length) { this.go(s, 'end'); return; }
    g.i++;
    this.go(s, g.mode === 'open' ? 'guess' : 'answer');
  });

  again = () => this.update((s) => {
    s.first = other(s.first);
    if (s.live) this.startLive(s);
    else this.startGame(s, 'here');
  });

  /** After guessing from a code: answer some yourself and send one back. */
  reply = () => this.update((s) => {
    s.first = other(s.g!.rounds[0].s);
    s.kind = 'send';
    this.startGame(s, 'send');
  });
}

/** Whether there is something to lock in. A scale always has a value. */
export function isReady(s: State): boolean {
  if (!s.g) return false;
  const { type } = question(s.g.rounds[s.g.i].q);
  if (type === 'scale') return true;
  return type === 'text' ? !!String(s.draft ?? '').trim() : s.draft != null;
}
