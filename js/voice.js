/**
 * Proximity voice chat over WebRTC.
 *
 * Every player connects to every other player (a small mesh — fine for <=8),
 * sends a muted-by-default microphone track, and plays each remote stream
 * through a gain + lowpass + stereo pan chain driven by in-world distance.
 *
 * Signalling rides on the existing game WebSocket via `{ t:'rtc', to, sdp|ice }`.
 */
export class VoiceChat {
  constructor({ onStatus } = {}) {
    this.onStatus = onStatus || (() => {});
    this.ctx = null;
    this.stream = null;
    this.peers = new Map();
    this.enabled = false;
    this.attempted = false;
    this.talking = false;
    this.selfId = null;
    this.send = () => {};
    this.status = 'idle';
  }

  get supported() {
    return typeof RTCPeerConnection !== 'undefined'
      && typeof (window.AudioContext || window.webkitAudioContext) !== 'undefined';
  }

  get micAvailable() {
    return !!(window.isSecureContext && navigator.mediaDevices?.getUserMedia);
  }

  setSender(fn) {
    this.send = fn;
  }

  setStatus(next) {
    if (next) this.status = next;
    this.onStatus({
      state: this.status,
      talking: this.talking,
      enabled: this.enabled,
      mic: !!this.stream,
    });
  }

  /** Create the audio context and (if allowed) grab the microphone.
   *  Never blocks the caller: the mic may arrive after peers are connected. */
  enable() {
    if (!this._promise) this._promise = this._enable();
    return this._promise;
  }

  async _enable() {
    if (!this.supported) {
      this.setStatus('unsupported');
      return false;
    }

    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!this.ctx) this.ctx = new AC();
    } catch {
      this.setStatus('unsupported');
      return false;
    }

    // we can already listen, even without a microphone
    this.enabled = true;

    if (this.stream) {
      this.setStatus('ready');
      this.attachMicToPeers();
      return true;
    }

    if (!this.micAvailable) {
      this.setStatus('no-mic');
      return true;
    }

    this.setStatus('requesting');
    const guard = setTimeout(() => {
      if (this.status === 'requesting') this.setStatus('denied');
    }, 15000);
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      clearTimeout(guard);
      this.setStatus('ready');
      this.attachMicToPeers();
    } catch {
      clearTimeout(guard);
      this.stream = null;
      this.setStatus('denied');
    }

    try { if (this.ctx.state === 'suspended') await this.ctx.resume(); } catch { /* ignore */ }

    this.setMic(false);
    return true;
  }

  /** Hand the microphone to peers that were created before it was available. */
  attachMicToPeers() {
    if (!this.stream) return;
    const track = this.stream.getAudioTracks()[0];
    if (!track) return;

    for (const e of this.peers.values()) {
      const tx = e.pc.getTransceivers()[0];
      if (tx) {
        try {
          tx.direction = 'sendrecv';
          tx.sender.replaceTrack(track);
        } catch { /* ignore */ }
      }
    }
  }

  /** Synthetic mic for testing / when the real one is unavailable. */
  useFakeMic() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
    }
    const dest = this.ctx.createMediaStreamDestination();
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    gain.gain.value = 0.02;
    osc.frequency.value = 220;
    osc.connect(gain).connect(dest);
    osc.start();
    this.stream = dest.stream;
    this.enabled = true;
    this.status = 'ready';
    this.setMic(false);
  }

  setMic(on) {
    const want = !!on && !!this.stream && this.enabled;
    this.talking = want;
    if (this.stream) {
      for (const track of this.stream.getAudioTracks()) track.enabled = want;
    }
    this.setStatus();
  }

  setSelf(id) {
    this.selfId = id;
  }

  setPeers(ids) {
    if (!this.enabled) return;
    const want = new Set((ids || []).filter((id) => id !== this.selfId));
    for (const id of [...this.peers.keys()]) {
      if (!want.has(id)) this.dropPeer(id);
    }
    for (const id of want) {
      if (!this.peers.has(id)) this.createPeer(id);
    }
  }

  createPeer(id) {
    let pc;
    try {
      pc = new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      });
    } catch {
      return;
    }

    const entry = {
      id,
      pc,
      polite: String(this.selfId) > String(id),
      makingOffer: false,
      ignoreOffer: false,
      gain: null,
    };
    this.peers.set(id, entry);

    if (this.stream) {
      const track = this.stream.getAudioTracks()[0];
      const tx = pc.addTransceiver('audio', { direction: 'sendrecv' });
      if (track) {
        try { tx.sender.replaceTrack(track); } catch { /* ignore */ }
      }
    } else {
      pc.addTransceiver('audio', { direction: 'sendrecv' });
    }

    pc.onicecandidate = ({ candidate }) => {
      if (candidate) this.send({ t: 'rtc', to: id, ice: candidate.toJSON() });
    };
    pc.ontrack = (ev) => {
      const stream = ev.streams && ev.streams[0] ? ev.streams[0] : new MediaStream([ev.track]);
      this.attachAudio(id, stream);
    };
    pc.onnegotiationneeded = async () => {
      try {
        entry.makingOffer = true;
        await pc.setLocalDescription();
        this.send({ t: 'rtc', to: id, sdp: pc.localDescription });
      } catch (err) {
        console.warn('voice offer failed', err);
      } finally {
        entry.makingOffer = false;
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') {
        try { pc.restartIce(); } catch { /* ignore */ }
      }
    };
  }

  async handleSignal(from, msg) {
    if (!this.enabled) return;
    let entry = this.peers.get(from);
    if (!entry) { this.createPeer(from); entry = this.peers.get(from); }
    if (!entry) return;

    const pc = entry.pc;
    try {
      if (msg.sdp) {
        const collision = msg.sdp.type === 'offer'
          && (entry.makingOffer || pc.signalingState !== 'stable');
        entry.ignoreOffer = !entry.polite && collision;
        if (entry.ignoreOffer) return;

        if (collision) {
          await Promise.all([
            pc.setLocalDescription({ type: 'rollback' }),
            pc.setRemoteDescription(msg.sdp),
          ]);
        } else {
          await pc.setRemoteDescription(msg.sdp);
        }

        if (msg.sdp.type === 'offer') {
          await pc.setLocalDescription();
          this.send({ t: 'rtc', to: from, sdp: pc.localDescription });
        }
      } else if (msg.ice) {
        try {
          await pc.addIceCandidate(msg.ice);
        } catch (err) {
          if (!entry.ignoreOffer) throw err;
        }
      }
    } catch (err) {
      console.warn('voice signal failed', err);
    }
  }

  attachAudio(id, stream) {
    const entry = this.peers.get(id);
    if (!entry || entry.gain || !this.ctx) return;

    const ctx = this.ctx;
    const src = ctx.createMediaStreamSource(stream);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 20000;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;

    src.connect(lp);
    lp.connect(gain);
    if (pan) {
      gain.connect(pan);
      pan.connect(ctx.destination);
    } else {
      gain.connect(ctx.destination);
    }

    entry.source = src;
    entry.lp = lp;
    entry.gain = gain;
    entry.pan = pan;
  }

  /**
   * Called every frame: shapes each remote voice by its distance from us.
   * `positions` is a Map of id -> { x, y }.
   */
  updateProximity(lx, ly, positions, active) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    for (const [id, e] of this.peers) {
      if (!e.gain) continue;

      let g = 0;
      let pan = 0;

      if (active) {
        const p = positions.get(id);
        if (p) {
          const d = Math.hypot(p.x - lx, p.y - ly);
          g = d <= 130 ? 1 : d >= 430 ? 0 : 1 - (d - 130) / 300;
          g *= g;
          pan = Math.max(-0.75, Math.min(0.75, (p.x - lx) / 340));
        }
      }

      e.gain.gain.setTargetAtTime(g, now, 0.06);
      e.lp.frequency.setTargetAtTime(600 + 15000 * g, now, 0.08);
      if (e.pan) e.pan.pan.setTargetAtTime(pan, now, 0.1);
    }
  }

  dropPeer(id) {
    const entry = this.peers.get(id);
    if (!entry) return;
    try {
      if (entry.source) entry.source.disconnect();
      if (entry.lp) entry.lp.disconnect();
      if (entry.gain) entry.gain.disconnect();
      if (entry.pan) entry.pan.disconnect();
    } catch { /* ignore */ }
    try { entry.pc.close(); } catch { /* ignore */ }
    this.peers.delete(id);
  }

  leave() {
    for (const id of [...this.peers.keys()]) this.dropPeer(id);
    this.setMic(false);
    this.setStatus();
  }

  dispose() {
    this.leave();
    if (this.stream) {
      for (const t of this.stream.getTracks()) t.stop();
      this.stream = null;
    }
    try { this.ctx?.close(); } catch { /* ignore */ }
    this.ctx = null;
    this.enabled = false;
  }
}
