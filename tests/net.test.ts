import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { connectPeer } from '@/game/net';

type Handler = (arg?: unknown) => void;
class Emitter {
  handlers: Record<string, Handler[]> = {};
  on(e: string, fn: Handler) { (this.handlers[e] ??= []).push(fn); }
  emit(e: string, arg?: unknown) { this.handlers[e]?.forEach((fn) => fn(arg)); }
}
class FakeConn extends Emitter {
  open = true;
  send = vi.fn();
}
const { peers } = vi.hoisted(() => ({ peers: [] as unknown[] }));
class FakePeer extends Emitter {
  conn = new FakeConn();
  destroyed = false;
  constructor() { super(); peers.push(this); }
  connect() { return this.conn; }
  // Like PeerJS, destroying a peer closes its connections, which say so.
  destroy() { this.destroyed = true; this.conn.emit('close'); }
}
vi.mock('peerjs', () => ({ Peer: function Peer() { return new FakePeer(); } }));

const all = peers as FakePeer[];
const guest = async (joined: boolean) => {
  const onFail = vi.fn();
  const net = await connectPeer({ code: 'ABCDE', host: false, joined: () => joined, onMessage: () => true, onOnline: () => {}, onFail });
  return { net, onFail };
};

beforeEach(() => { all.length = 0; vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('reconnects once after the other phone goes quiet, not over and over', async () => {
  const { net } = await guest(true);
  all[0].emit('open');
  all[0].conn.emit('data', {});
  vi.advanceTimersByTime(15000);
  expect(all).toHaveLength(2);
  all[1].emit('open');
  // The second connection is healthy, so it should be left alone.
  for (let i = 0; i < 10; i++) { all[1].conn.emit('data', {}); vi.advanceTimersByTime(2000); }
  expect(all).toHaveLength(2);
  net.close();
});

it('gives a host who briefly dropped off a few chances before giving up', async () => {
  const { net, onFail } = await guest(false);
  for (let i = 0; i < 3; i++) {
    all[i].emit('error', { type: 'peer-unavailable' });
    expect(onFail).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2500);
  }
  all[3].emit('error', { type: 'peer-unavailable' });
  expect(onFail).toHaveBeenCalledExactlyOnceWith('missing');
  net.close();
});
