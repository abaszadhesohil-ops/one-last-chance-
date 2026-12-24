/** Local-network link. Android uses the native `Lan` plugin (TCP + UDP discovery); a browser uses
 *  BroadcastChannel, which connects two tabs of one device and is only meant for testing. */
export interface LinkEvents { open(): void; message(data: unknown): void; closed(reason: string): void; found(ip: string, name?: string): void; }
export interface Link {
  readonly native: boolean;
  host(opts?: { name?: string }): Promise<string>;
  search(): Promise<void>;
  join(ip: string): Promise<void>;
  send(data: unknown): void;
  close(): void;
}
type Plugin = Record<'host' | 'search' | 'join' | 'send' | 'close', (o?: object) => Promise<{ ip?: string }>> & {
  addListener(n: string, f: (e: { data?: string; reason?: string; ip?: string; name?: string }) => void): unknown;
};
const plugin = (): Plugin | undefined => (globalThis as unknown as { Capacitor?: { Plugins?: { Lan?: Plugin } } }).Capacitor?.Plugins?.Lan;

export function parse(text: string): unknown { try { return JSON.parse(text); } catch { return null; } }

let wired = false;
let sink: LinkEvents | null = null;

export function createLink(events: LinkEvents): Link {
  const lan = plugin();
  if (lan) {
    sink = events;
    if (!wired) {
      wired = true;
      lan.addListener('open', () => sink?.open());
      lan.addListener('message', (e) => sink?.message(parse(e.data ?? '')));
      lan.addListener('closed', (e) => sink?.closed(e.reason ?? 'Connection lost'));
      lan.addListener('found', (e) => sink?.found(e.ip ?? '', e.name));
    }
    return {
      native: true,
      host: async (o) => (await lan.host({ name: o?.name ?? '' })).ip ?? '',
      search: async () => { await lan.search(); },
      join: async (ip) => { await lan.join({ ip }); },
      send: (data) => { void lan.send({ data: JSON.stringify(data) }); },
      close: () => { if (sink === events) sink = null; void lan.close(); },
    };
  }
  let ch: BroadcastChannel | null = null, role = '', peer = false;
  const roomName = 'ONE LAST CHANCE';
  const open = (r: string) => {
    role = r; ch = new BroadcastChannel('olc.arena');
    ch.onmessage = ({ data: m }: MessageEvent<{ k: string; d?: unknown }>) => {
      if (role === 'host' && m.k === 'who' && !peer) ch!.postMessage({ k: 'room', d: roomName });
      else if (role === 'guest' && m.k === 'room' && !peer) events.found('this-device', typeof m.d === 'string' ? m.d : roomName);
      else if (role === 'host' && m.k === 'join' && !peer) { peer = true; ch!.postMessage({ k: 'ok' }); events.open(); }
      else if (role === 'guest' && m.k === 'ok' && !peer) { peer = true; events.open(); }
      else if (peer && m.k === 'data') events.message(m.d);
      else if (peer && m.k === 'bye') { peer = false; events.closed('The other player left'); }
    };
  };
  return {
    native: false,
    host: async () => { open('host'); return 'this-device'; },
    search: async () => { if (!ch) open('guest'); ch!.postMessage({ k: 'who' }); },
    join: async () => { if (!ch) open('guest'); ch!.postMessage({ k: 'join' }); },
    send: (d) => { if (peer) ch?.postMessage({ k: 'data', d }); },
    close: () => { if (peer) ch?.postMessage({ k: 'bye' }); peer = false; ch?.close(); ch = null; },
  };
}
