import type { DataConnection, Peer } from 'peerjs';

/** Why live play stopped. */
export type Failure = 'missing' | 'offline';

export interface NetOptions {
  code: string;
  host: boolean;
  /** Whether the other player has been here before, so it is worth waiting for them. */
  joined: () => boolean;
  /** Returns true if the message came from the other player. */
  onMessage: (data: unknown) => boolean;
  onOnline: (online: boolean) => void;
  onFail: (why: Failure) => void;
}

export interface Net {
  set: (state: unknown) => void;
  close: () => void;
}

export type Connect = (o: NetOptions) => Promise<Net>;

const BEAT = 3000;
const AWAY_AFTER = 11000;
const RECONNECT_AFTER = 14000;
/** A host who switches apps to send the code drops off for a moment, so do not give up at once. */
const TRIES = 4;

/** Connects the two phones directly, using PeerJS and its free public service to find each other. */
export const connectPeer: Connect = async (o) => {
  const { Peer: PeerClass } = await import('peerjs');
  const id = `kabisado-2-${o.code.toLowerCase()}`;
  let peer: Peer | null = null;
  let conns: DataConnection[] = [];
  let state: unknown = null;
  let closed = false;
  let lastSeen = 0;
  let missing = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const again = () => {
    if (closed) return;
    clearTimeout(retry);
    retry = setTimeout(open, 2500);
  };

  function open() {
    if (closed) return;
    clearTimeout(retry);
    const old = peer;
    const p = o.host ? new PeerClass(id) : new PeerClass();
    // Set these before destroying the old one, so its closing connections are known to be stale.
    peer = p;
    conns = [];
    old?.destroy();
    const current = () => p === peer && !closed;

    const hook = (c: DataConnection) => {
      if (!current()) return;
      conns.push(c);
      c.on('open', () => { if (state) c.send(state); });
      c.on('data', (data) => { if (current() && o.onMessage(data)) lastSeen = Date.now(); });
      c.on('close', () => {
        if (!current()) return;
        conns = conns.filter((x) => x !== c);
        if (!o.host) again();
      });
    };

    p.on('open', () => { if (current() && !o.host) hook(p.connect(id, { reliable: true })); });
    p.on('connection', hook);
    p.on('disconnected', () => {
      setTimeout(() => { if (current() && !p.destroyed && p.disconnected) p.reconnect(); }, 1500);
    });
    p.on('error', (e) => {
      if (!current()) return;
      if (e.type === 'browser-incompatible') o.onFail('offline');
      else if (e.type === 'peer-unavailable' && !o.joined() && ++missing >= TRIES) o.onFail('missing');
      else if (!conns.some((c) => c.open)) again();
    });
  }

  open();
  const beat = setInterval(() => {
    for (const c of conns) if (c.open && state) c.send(state);
    const quiet = Date.now() - lastSeen;
    o.onOnline(quiet < AWAY_AFTER);
    if (!o.host && lastSeen && quiet > RECONNECT_AFTER) {
      lastSeen = Date.now() - AWAY_AFTER; // still away, but leave time for this attempt
      open();
    }
  }, BEAT);

  return {
    set(next) {
      state = next;
      for (const c of conns) if (c.open) c.send(state);
    },
    close() {
      closed = true;
      clearInterval(beat);
      clearTimeout(retry);
      peer?.destroy();
    },
  };
};
