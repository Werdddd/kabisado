import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeCode } from '@/game/codes';
import { makeRounds, question } from '@/game/engine';
import type { Connect, NetOptions } from '@/game/net';
import { QUESTIONS } from '@/game/questions';
import { GameStore, restore } from '@/game/store';

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

/** Two phones joined by a wire that remembers everything sent over it. */
function wire() {
  const ends: (NetOptions & { state?: string })[] = [];
  const log: { host: boolean; text: string }[] = [];
  const deliver = (from: typeof ends[number]) => {
    const text = from.state;
    if (!text) return;
    queueMicrotask(() => ends.filter((e) => e !== from).forEach((e) => e.onMessage(JSON.parse(text))));
  };
  const connect: Connect = async (o) => {
    const end: typeof ends[number] = { ...o };
    ends.push(end);
    ends.filter((e) => e !== end).forEach(deliver);
    return {
      set(state) { end.state = JSON.stringify(state); log.push({ host: o.host, text: end.state }); deliver(end); },
      close() { const i = ends.indexOf(end); if (i >= 0) ends.splice(i, 1); },
    };
  };
  return { connect, log, resend: () => ends.forEach(deliver) };
}

const settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };
const round = (g: GameStore) => { const { g: x } = g.getState(); return x!.rounds[x!.i]; };

function answerCurrent(g: GameStore, text = 'something') {
  const { type } = question(round(g).q);
  g.setDraft(type === 'text' ? text : type === 'scale' ? 9 : 1);
  g.lock();
}

async function joined(moods?: string[]) {
  const w = wire(), hostStore = memory();
  const host = new GameStore({ connect: w.connect, storage: hostStore }), guest = new GameStore({ connect: w.connect });
  host.setName(0, 'Ana'); host.setup('live'); host.setLength(8);
  if (moods) host.confirmAdult(moods.includes('spicy'));
  host.start(); await settle();
  guest.setName(0, 'Ben'); guest.setCode(host.getState().live!.code); guest.join(); await settle();
  return { ...w, host, guest, hostStore };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('live play', () => {
  it('plays a whole game, with both phones in step', async () => {
    const { host, guest, resend } = await joined();
    expect(host.getState().names).toEqual(['Ana', 'Ben']);
    expect(guest.getState().names).toEqual(['Ana', 'Ben']);
    guest.ready(); await settle();
    host.begin(); await settle();
    for (let i = 0; i < 8; i++) {
      expect(host.getState().g!.i).toBe(i);
      const [a, b] = round(host).s === 0 ? [host, guest] : [guest, host];
      expect([a.getState().v, b.getState().v]).toEqual(['answer', 'guess']);
      answerCurrent(a); await settle();
      expect(a.getState().v).toBe('wait');
      resend(); await settle();
      answerCurrent(b); await settle();
      expect([a.getState().v, b.getState().v]).toEqual(['reveal', 'reveal']);
      if (question(round(a).q).type === 'text') { a.judge(1); await settle(); }
      expect(round(host)).toEqual(round(guest));
      host.next(); await settle();
      expect(host.getState().v).toBe('reveal');
      guest.next(); await settle();
    }
    expect([host.getState().v, guest.getState().v]).toEqual(['end', 'end']);
    host.again(); await settle();
    expect(guest.getState().g!.i).toBe(0);
    expect(guest.getState().g!.rounds.map((r) => r.q)).toEqual(host.getState().g!.rounds.map((r) => r.q));
  });

  it('never sends an answer before the other player has locked theirs', async () => {
    const { host, guest, log } = await joined();
    guest.ready(); await settle();
    host.begin(); await settle();
    log.length = 0;
    answerCurrent(host); await settle();
    expect(log.length).toBeGreaterThan(0);
    for (const m of log) expect(JSON.parse(m.text).a).toEqual(m.host ? { 0: 0 } : {});
    expect(round(guest).ans).toBeNull();
    answerCurrent(guest); await settle();
    expect(guest.getState().v).toBe('reveal');
    expect(round(guest).ans).not.toBeNull();
  });

  it('skips a round for both', async () => {
    const { host, guest } = await joined();
    guest.ready(); await settle(); host.begin(); await settle();
    answerCurrent(host); await settle();
    guest.skip(); await settle();
    expect([host.getState().v, guest.getState().v]).toEqual(['reveal', 'reveal']);
    host.next(); guest.next(); await settle();
    expect(host.getState().g!.i).toBe(1);
  });

  it('asks the guest about age before a Spicy game', async () => {
    const { host, guest } = await joined();
    guest.ready(); await settle();
    host.confirmAdult(true); await settle();
    host.begin();
    expect(host.getState().g).toBeNull();
    guest.ready(); await settle();
    host.begin();
    expect(host.getState().g).not.toBeNull();
  });

  it('picks the game up again after a reload', async () => {
    const { host, guest, hostStore, connect } = await joined();
    guest.ready(); await settle(); host.begin(); await settle();
    answerCurrent(host); await settle();
    host.dispose();
    const back = new GameStore({ connect, storage: hostStore });
    back.boot(); await settle();
    expect(back.getState().v).toBe('wait');
    answerCurrent(guest); await settle();
    expect([back.getState().v, guest.getState().v]).toEqual(['reveal', 'reveal']);
  });

  it('turns away a third player', async () => {
    const { host, connect } = await joined();
    const third = new GameStore({ connect });
    third.setName(0, 'Cy'); third.setCode(host.getState().live!.code); third.join(); await settle();
    expect(third.getState()).toMatchObject({ v: 'home', live: null, names: ['Cy', expect.any(String)] });
    expect(third.getState().msg).toContain('already has two');
    expect(host.getState().names[1]).toBe('Ben');
  });

  it('gives up on a code nobody is using', async () => {
    const g = new GameStore({ connect: wire().connect });
    g.setName(0, 'Ben'); g.setCode('ABCDE'); g.join(); await settle();
    vi.advanceTimersByTime(21000);
    expect(g.getState().v).toBe('home');
    expect(g.getState().msg).toContain('No game found');
  });
});

describe('other ways to play', () => {
  it('plays on one phone to the end', () => {
    const g = new GameStore({ connect: wire().connect });
    g.setName(0, 'Ana'); g.setName(1, 'Ben'); g.setup('here'); g.setLength(8); g.start();
    for (let i = 0; i < 8; i++) {
      expect(g.getState().v).toBe('answer'); answerCurrent(g);
      expect(g.getState().v).toBe('pass'); g.take();
      if (i === 3) g.skip(); else answerCurrent(g);
      if (!round(g).skip && question(round(g).q).type === 'text') g.judge(1);
      g.next();
    }
    expect(g.getState().v).toBe('end');
  });

  it('sends a link, opens it as the guesser, and replies', () => {
    const a = new GameStore({ connect: wire().connect });
    a.setName(0, 'Ana'); a.setName(1, 'Ben'); a.setup('send'); a.start();
    for (let i = 0; i < 8; i++) answerCurrent(a);
    expect(a.getState().v).toBe('sent');
    const { names, g: sent, group } = a.getState();
    const b = new GameStore({ connect: wire().connect });
    b.openCode(makeCode(names, sent!.rounds, group));
    expect(b.getState()).toMatchObject({ v: 'opened', names: ['Ben', 'Ana'] });
    b.take();
    for (let i = 0; i < 8; i++) { answerCurrent(b); if (question(round(b).q).type === 'text') b.judge(1); b.next(); }
    expect(b.getState().v).toBe('end');
    b.reply();
    expect(b.getState()).toMatchObject({ v: 'answer', first: 0, names: ['Ben', 'Ana'] });
  });

  it('says so when a link is broken', () => {
    const g = new GameStore({ connect: wire().connect });
    g.boot('#play=abc');
    expect(g.getState()).toMatchObject({ v: 'home', g: null });
    expect(g.getState().msg).toContain('link');
  });
});

describe('saved games', () => {
  const v1 = {
    v: 'guess', names: ['Ana', 'Ben'], group: 'jowa', moods: ['deep'], len: 8, first: 0, stake: 'x', seen: [1, 2],
    mine: [['mine', 'text', 'Hi?', 0, 'Talk', 'jowa']], g: { mode: 'here', i: 0, stake: '', rounds: makeRounds([3], () => 0) }, live: null,
  };
  it('carry over from the first version', () => {
    expect(restore(JSON.stringify(v1))).toMatchObject(v1);
  });
  it('drop what can no longer be used, but keep names and questions', () => {
    const live = { ...v1, names: ['Ana', 'Ben'], live: { host: false, code: 'ABCDE', a: {} } };
    expect(restore(JSON.stringify(live))).toMatchObject({ v: 'home', live: null, g: null, names: ['Ben', 'Ana'], mine: v1.mine });
    expect(restore(JSON.stringify({ ...v1, g: { ...v1.g, rounds: [{ q: QUESTIONS.length }] } }))).toMatchObject({ v: 'home', g: null });
    expect(restore('{oops')).toMatchObject({ v: 'home' });
  });
});
