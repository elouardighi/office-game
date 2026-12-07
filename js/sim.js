/**
 * Shared office-sim state.
 * - Single player: runs locally and persists to localStorage.
 * - Multiplayer: server is authoritative; client applies snapshots and sends actions.
 */
const SAVE_KEY = 'northwind:sim:v1';

function uid() { return 'm' + Math.random().toString(36).slice(2, 10); }
function now() { return Date.now(); }
function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

const MISSION_TEMPLATES = [
  { id:'invoice', title:'Fix the Invoice', app:'mail', reward: 120, heat: 2, time: 90,
    desc:'A "client" sent a messy invoice. Review it and mark it as processed.',
    steps:['Open Mail', 'Read the invoice message', 'Click Process'], type:'mail' },
  { id:'delivery', title:'Confirm Delivery', app:'mail', reward: 90, heat: 1, time: 75,
    desc:'Confirm a fake delivery notification so the operation looks legit.',
    steps:['Open Mail', 'Reply with confirmation'], type:'mail' },
  { id:'research', title:'Market Research', app:'browser', reward: 140, heat: 2, time: 100,
    desc:'Look up a fictional company on the intranet marketplace and collect the listing ID.',
    steps:['Open Browser', 'Find the listing', 'Copy listing ID'], type:'browser' },
  { id:'website', title:'Polish the Landing Page', app:'browser', reward: 160, heat: 3, time: 110,
    desc:'Fix the fake storefront copy so it converts better.',
    steps:['Open Browser', 'Open Site Manager', 'Publish changes'], type:'browser' },
  { id:'transfer', title:'Record a Transfer', app:'finance', reward: 110, heat: 2, time: 80,
    desc:'Log a virtual transfer in the books (totally fictional).',
    steps:['Open Finance', 'Record the transfer'], type:'finance' },
  { id:'audit', title:'Cook the Books', app:'finance', reward: 180, heat: 4, time: 120,
    desc:"Balance today's ledger before anyone notices.",
    steps:['Open Finance', 'Balance ledger'], type:'finance' },
  { id:'chat', title:'Calm the "Customer"', app:'chat', reward: 100, heat: 2, time: 80,
    desc:'Send a reassuring message in team chat.',
    steps:['Open Messages', 'Send the template reply'], type:'chat' },
  { id:'scrub', title:'Scrub the Logs', app:'terminal', reward: 200, heat: 5, time: 130,
    desc:'Run a cleanup command in the terminal mini-game.',
    steps:['Open Terminal', 'Run clean-logs'], type:'terminal' },
];

const SHOP = [
  { id:'coffee2', name:'Better Coffee Machine', cost: 350, desc:'Focus drains slower.', kind:'upgrade' },
  { id:'plant', name:'Office Plant', cost: 120, desc:'Morale +10. Purely cosmetic.', kind:'decor' },
  { id:'chair2', name:'Ergo Chair', cost: 260, desc:'Look professional while scheming.', kind:'decor' },
  { id:'pc2', name:'Faster Office PC', cost: 500, desc:'Missions pay +10%.', kind:'upgrade' },
  { id:'server', name:'Server Rack', cost: 900, desc:'Unlocks bigger jobs.', kind:'upgrade' },
];

const RANDOM_EVENTS = [
  { id:'outage', title:'Internet outage', text:'The Wi-Fi drops for a moment. Missions paused briefly.', effect:'pause', duration: 20 },
  { id:'inspection', title:'Surprise inspection', text:'Someone is asking questions. Keep heat low.', effect:'heat', amount: 8 },
  { id:'bonus', title:'High-reward lead', text:'A juicy lead appears. New mission payout boosted.', effect:'bonus', amount: 80 },
  { id:'breakdown', title:'Computer breakdown', text:'A PC starts making sad noises. -$40 repairs.', effect:'money', amount: -40 },
];

function makeMission(template, day) {
  return {
    uid: uid(),
    templateId: template.id,
    title: template.title,
    app: template.app,
    type: template.type,
    desc: template.desc,
    steps: template.steps,
    reward: template.reward + Math.floor(Math.random()*30),
    heat: template.heat,
    time: template.time,
    status: 'available', // available | active | done | expired
    progress: 0,
    day,
    createdAt: now(),
  };
}

function defaultState() {
  const day = 1;
  const missions = [];
  const pool = [...MISSION_TEMPLATES].sort(() => Math.random()-0.5).slice(0,4);
  for (const t of pool) missions.push(makeMission(t, day));
  return {
    version: 1,
    money: 250,
    heat: 8,
    day,
    xp: 0,
    level: 1,
    completed: 0,
    failed: 0,
    inbox: [
      { id: uid(), from:'ops@northwind.local', subject:'Welcome to the operation', body:"Team,\n\nYour office is live. Open the Mission Board or Mail to pick up your first job.\n\nRemember: this is all fictional. Be funny, be fast, don't get caught.\n\n- Ops", time:'9:00 AM', read:false, missionUid: missions[0]?.uid || null, kind:'mission' },
      { id: uid(), from:'it@northwind.local', subject:'Desktop upgrade', body:'The new in-game desktop is ready.\nDouble-click icons to open apps. Try the Terminal.\n\n- IT', time:'8:45 AM', read:false, kind:'info' },
    ],
    missions,
    shop: SHOP.map(x => ({...x, owned: false})),
    inventory: [],
    events: [],
    log: [{ t: now(), text: 'Office opened. Time to make some totally fictional money.' }],
    chat: [{ id: uid(), from:'System', text:'Welcome to the office chat.', at: now() }],
    lastEventAt: now(),
    lastMissionAt: now(),
  };
}

export class GameSim {
  constructor({ online=false, sender=null } = {}) {
    this.online = online;
    this.sender = sender; // (msg) => void
    this.listeners = new Set();
    this.state = defaultState();
    this.load();
  }

  onChange(fn){ this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(){ for (const fn of this.listeners) fn(this.state); this.save(); }
  setSender(fn){ this.sender = fn; }
  setOnline(v){ this.online = !!v; }

  load() {
    if (this.online) return;
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version === 1) this.state = { ...defaultState(), ...parsed };
    } catch { /* ignore */ }
  }
  save() {
    if (this.online) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.state)); } catch { /* ignore */ }
  }
  reset() {
    this.state = defaultState();
    this.save();
    this.emit();
  }

  snapshot() { return JSON.parse(JSON.stringify(this.state)); }
  applySnapshot(s) {
    if (!s || typeof s !== 'object') return;
    this.state = { ...this.state, ...s };
    // don't persist server snapshots as local single-player save
    for (const fn of this.listeners) fn(this.state);
  }

  // ---- actions ----
  act(type, payload={}) {
    if (this.online) {
      this.sender?.({ t:'sim', action:type, payload });
      return { ok:true, pending:true };
    }
    return this.applyAction(type, payload, { local:true });
  }

  applyAction(type, payload={}, opts={}) {
    const s = this.state;
    const res = { ok:false, msg:'Unknown action.' };
    const pushLog = (text) => { s.log.unshift({ t: now(), text }); s.log = s.log.slice(0, 40); };

    switch (type) {
      case 'acceptMission': {
        const m = s.missions.find(x => x.uid === payload.uid);
        if (!m) { res.msg = 'Mission not found.'; break; }
        if (m.status !== 'available') { res.msg = 'Mission is not available.'; break; }
        if (s.missions.filter(x=>x.status==='active').length >= 3) { res.msg = 'You can only handle 3 active missions.'; break; }
        m.status = 'active'; m.acceptedAt = now();
        pushLog(`Accepted mission: ${m.title}`);
        res.ok = true; res.msg = `Mission accepted: ${m.title}`;
        break;
      }
      case 'completeMission': {
        const m = s.missions.find(x => x.uid === payload.uid);
        if (!m) { res.msg = 'Mission not found.'; break; }
        if (m.status !== 'active') { res.msg = 'Mission is not active.'; break; }
        if (payload.proof !== m.type && payload.proof !== 'any') { res.msg = 'Wrong tool for that mission.'; break; }
        m.status = 'done'; m.doneAt = now();
        let payout = m.reward;
        if (s.inventory.includes('pc2')) payout = Math.round(payout * 1.1); // Faster Office PC
        if (s.inventory.includes('server')) payout += 20; // Server Rack bonus
        s.money += payout;
        s.xp += 10 + Math.round(payout / 20);
        s.heat = clamp(s.heat + m.heat, 0, 100);
        s.completed += 1;
        const newLevel = 1 + Math.floor(s.xp / 120);
        if (newLevel > s.level) { s.level = newLevel; pushLog(`Level up! You reached level ${s.level}.`); }
        pushLog(`Completed "${m.title}" (+${payout}).`);
        s.inbox.unshift({ id: uid(), from:'finance@northwind.local', subject:`Payment received: ${payout}`, body:`Mission "${m.title}" completed.\n\n+${payout} added to company balance.\nHeat +${m.heat}.`, time: timeLabel(), read:false, kind:'receipt' });
        this._maybeSpawnMission();
        res.ok = true; res.msg = `+${payout} (fictional)`; res.reward = payout;
        break;
      }
      case 'buy': {
        const item = s.shop.find(x => x.id === payload.id);
        if (!item) { res.msg='Item not found.'; break; }
        if (item.owned) { res.msg='Already owned.'; break; }
        if (s.money < item.cost) { res.msg='Not enough money.'; break; }
        s.money -= item.cost; item.owned = true; s.inventory.push(item.id);
        if (item.id === 'plant') s.heat = clamp(s.heat - 5, 0, 100);
        pushLog(`Purchased ${item.name} for ${item.cost}.`);
        s.inbox.unshift({ id:uid(), from:'store@northwind.local', subject:`Order confirmed: ${item.name}`, body:`Thanks for your purchase.\n\n${item.name}\nCost: ${item.cost}\n\nIt has been delivered to the office (fictionally).`, time: timeLabel(), read:false, kind:'shop' });
        res.ok = true; res.msg = `Bought ${item.name}`;
        break;
      }
      case 'chat': {
        const text = String(payload.text || '').trim().slice(0, 240);
        if (!text) { res.msg='Empty message.'; break; }
        s.chat.push({ id: uid(), from: payload.from || 'You', text, at: now() });
        s.chat = s.chat.slice(-60);
        res.ok = true;
        break;
      }
      case 'readMail': {
        const m = s.inbox.find(x => x.id === payload.id);
        if (m) m.read = true;
        res.ok = true; break;
      }
      case 'coolHeat': {
        if (s.money < 75) { res.msg='Need $75 for PR cleanup.'; break; }
        s.money -= 75; s.heat = clamp(s.heat - 15, 0, 100);
        pushLog('Paid $75 for PR cleanup. Heat reduced.');
        res.ok = true; res.msg='Heat reduced.'; break;
      }
      case 'tick': {
        this._tick();
        res.ok = true; break;
      }
      case 'reset': {
        if (!this.online) { this.reset(); return { ok:true, msg:'Reset.' }; }
        res.msg = 'Host only.'; break;
      }
      default: break;
    }

    if (res.ok) this.emit();
    return res;
  }

  _maybeSpawnMission() {
    const s = this.state;
    const activeOrAvail = s.missions.filter(m => m.status === 'available' || m.status === 'active').length;
    if (activeOrAvail >= 5) return;
    const used = new Set(s.missions.filter(m=>m.status!=='done'&&m.status!=='expired').map(m=>m.templateId));
    let pool = MISSION_TEMPLATES.filter(t => !used.has(t.id));
    if (!s.inventory.includes('server')) pool = pool.filter(t => t.reward < 180);
    if (!pool.length) pool = MISSION_TEMPLATES.filter(t => !used.has(t.id));
    const arr = pool.length ? pool : MISSION_TEMPLATES;
    const t = arr[(Math.random()*arr.length)|0];
    const m = makeMission(t, s.day);
    if (s.inventory.includes('server') && m.reward >= 180) m.title = 'BIG JOB: ' + m.title;
    s.missions.push(m);
    s.inbox.unshift({ id:uid(), from:'ops@northwind.local', subject:`New mission: ${m.title}`, body:`${m.desc}\n\nReward: ${m.reward}\nHeat: +${m.heat}\nApp: ${m.app}`, time: timeLabel(), read:false, kind:'mission', missionUid: m.uid });
    s.log.unshift({ t: now(), text: `New mission available: ${m.title}` });
  }

  _tick() {
    const s = this.state;
    for (const m of s.missions) {
      if (m.status === 'active' && m.acceptedAt && now() - m.acceptedAt > m.time * 1000) {
        m.status = 'expired';
        s.heat = clamp(s.heat + 2, 0, 100);
        s.failed += 1;
        s.log.unshift({ t: now(), text: `Mission expired: ${m.title}` });
      }
    }
    if (now() - s.lastMissionAt > 25000) {
      s.lastMissionAt = now();
      this._maybeSpawnMission();
    }
    if (now() - s.lastEventAt > 60000 && Math.random() < 0.35) {
      s.lastEventAt = now();
      const ev = RANDOM_EVENTS[(Math.random()*RANDOM_EVENTS.length)|0];
      const e = { ...ev, uid: uid(), at: now() };
      s.events.unshift(e); s.events = s.events.slice(0,8);
      if (ev.effect === 'heat') s.heat = clamp(s.heat + ev.amount, 0, 100);
      if (ev.effect === 'money') s.money = Math.max(0, s.money + ev.amount);
      if (ev.effect === 'bonus') { const m = s.missions.find(x=>x.status==='available'); if (m) m.reward += ev.amount; }
      s.log.unshift({ t: now(), text: `Event: ${ev.title} — ${ev.text}` });
      s.inbox.unshift({ id:uid(), from:'alerts@northwind.local', subject:`Event: ${ev.title}`, body: ev.text, time: timeLabel(), read:false, kind:'event' });
    }
    // plant helps passive heat decay
    const decay = s.inventory.includes('plant') ? 0.35 : 0.2;
    s.heat = clamp(s.heat - decay, 0, 100);
  }

  getActiveMissions() { return this.state.missions.filter(m => m.status === 'active'); }
  getAvailableMissions() { return this.state.missions.filter(m => m.status === 'available'); }

  _checkAchievements() {
    const s = this.state;
    s.achievements = s.achievements || [];
    const unlock = (id, name) => { if (!s.achievements.find(a=>a.id===id)) { s.achievements.push({id,name,at:now()}); this._pushLog('Achievement unlocked: ' + name); } };
    if (s.completed >= 1) unlock('first', 'First Payday');
    if (s.completed >= 5) unlock('five', 'Getting the Hang of It');
    if (s.money >= 1000) unlock('k1', 'Four Figures');
    if (s.money >= 3000) unlock('k3', 'Serious Money');
    if (s.inventory.length >= 1) unlock('buyer', 'Office Shopper');
    if (s.inventory.length >= 4) unlock('upgraded', 'Fully Upgraded');
    if (s.heat <= 10) unlock('clean', 'Squeaky Clean');
    if (s.level >= 3) unlock('lvl3', 'Middle Management');
    if (s.level >= 5) unlock('lvl5', 'Executive Suite');
  }
}

function timeLabel(){
  const d = new Date();
  let hr = d.getHours()%12; if (hr===0) hr=12;
  return hr + ':' + String(d.getMinutes()).padStart(2,'0') + ' ' + (d.getHours()<12?'AM':'PM');
}

export function fmtMoney(n){ return '$' + Math.max(0, Math.floor(n)).toLocaleString('en-US'); }
