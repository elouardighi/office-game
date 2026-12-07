/**
 * Thin WebSocket client with a tiny event bus.
 * Used by the lobby screens and by the in-game position sync.
 */
export class Net {
  constructor() {
    this.ws = null;
    this.handlers = new Map();
    this.open = false;
  }

  connect(url, timeoutMs = 5000) {
    return new Promise((resolve, reject) => {
      let settled = false;
      let ws;
      try {
        ws = new WebSocket(url);
      } catch (e) {
        reject(new Error('Bad server address'));
        return;
      }
      this.ws = ws;

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { ws.close(); } catch { /* ignore */ }
        reject(new Error('The server did not answer.'));
      }, timeoutMs);

      ws.onopen = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.open = true;
        resolve();
      };

      ws.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new Error('Could not reach that address.'));
      };

      ws.onclose = () => {
        this.open = false;
        this.emit('closed', {});
      };

      ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch { return; }
        if (msg && typeof msg.t === 'string') this.emit(msg.t, msg);
      };
    });
  }

  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(fn);
    return () => this.handlers.get(type)?.delete(fn);
  }

  emit(type, payload) {
    const set = this.handlers.get(type);
    if (set) for (const fn of set) fn(payload);
  }

  send(obj) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
      return true;
    }
    return false;
  }

  close() {
    if (!this.ws) return;
    try { this.ws.close(); } catch { /* ignore */ }
    this.ws = null;
    this.open = false;
  }

  dispose() {
    this.handlers.clear();
    this.close();
  }
}

/** Turn "192.168.1.20", "https://host:8443/" or "host:8123" into a ws(s) url. */
export function toWsUrl(input, fallbackPort = 8123) {
  let s = String(input || '').trim();
  if (!s) return null;

  let scheme = null;
  if (/^https:\/\//i.test(s)) { scheme = 'wss'; s = s.replace(/^https:\/\//i, ''); }
  else if (/^http:\/\//i.test(s)) { scheme = 'ws'; s = s.replace(/^http:\/\//i, ''); }
  else if (/^wss:\/\//i.test(s)) { scheme = 'wss'; s = s.replace(/^wss:\/\//i, ''); }
  else if (/^ws:\/\//i.test(s)) { scheme = 'ws'; s = s.replace(/^ws:\/\//i, ''); }

  s = s.split('/')[0];
  if (!s) return null;

  // IPv6 in brackets, e.g. [::1]:8123
  if (s.startsWith('[')) {
    if (!s.includes(']:')) s += `:${fallbackPort}`;
  } else if (!/:\d+$/.test(s)) {
    s += `:${fallbackPort}`;
  }

  if (!scheme) scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${s}/ws`;
}

export function wsUrlHere() {
  const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
  const host = location.host || `localhost:${8123}`;
  return `${scheme}://${host}/ws`;
}
