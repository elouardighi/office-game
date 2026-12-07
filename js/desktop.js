/**
 * In-game desktop PC overlay.
 * Opens when the player uses a desk computer. Mouse-driven mini OS.
 */
export function initDesktop({ onOpen, onClose, onLeave, sim, sendSim }) {
  const desktop = document.getElementById('desktop');
  const surface = document.getElementById('deskSurface');
  const iconsEl = document.getElementById('deskIcons');
  const winEl = document.getElementById('deskWindows');
  const taskbar = document.getElementById('deskTasks');
  const startBtn = document.getElementById('deskStartBtn');
  const startMenu = document.getElementById('deskStartMenu');
  const closeBtn = document.getElementById('deskClose');
  const matrixEl = document.getElementById('deskMatrix');
  const clockEl = document.getElementById('deskClock');

  const windows = [];
  let zCounter = 10;
  let open = false;
  let builtIcons = false;
  let clockTimer = null;
  let matrixHandle = null;

  const ICONS = {
    files: `<svg viewBox="0 0 32 32" width="1em" height="1em" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 8.5A2.5 2.5 0 0 1 5.5 6H12l2 2.5h12.5A2.5 2.5 0 0 1 29 11v12.5a2.5 2.5 0 0 1-2.5 2.5h-21A2.5 2.5 0 0 1 3 23.5v-15Z" fill="#F6C76E"/><path d="M3 11h26v12.5a2.5 2.5 0 0 1-2.5 2.5h-21A2.5 2.5 0 0 1 3 23.5V11Z" fill="#F2B84B"/><path d="M5.5 6H12l2 2.5H5.5A2.5 2.5 0 0 1 3 6V8.5A2.5 2.5 0 0 1 5.5 6Z" fill="#E7A93A"/></svg>`,
    mail: `<svg viewBox="0 0 32 32" width="1em" height="1em" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="7" width="26" height="18" rx="3" fill="#5AA7E8"/><path d="M5 9l11 9 11-9" stroke="#DDF0FF" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 23l7.5-7M27 23l-7.5-7" stroke="#B9DAF7" stroke-width="1.6" stroke-linecap="round"/></svg>`,
    term: `<svg viewBox="0 0 32 32" width="1em" height="1em" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="6" width="26" height="20" rx="3" fill="#1F2937"/><rect x="3" y="6" width="26" height="5" rx="3" fill="#374151"/><path d="M8 16l3 2.5L8 21" stroke="#4ADE80" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 21h5" stroke="#86EFAC" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    browser: `<svg viewBox="0 0 32 32" width="1em" height="1em" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="16" cy="16" r="12" fill="#4F8EF7"/><path d="M4.5 16h23" stroke="#DCEBFF" stroke-width="1.4"/><path d="M16 4c3 3.2 4.8 7.4 4.8 12S19 24.8 16 28c-3-3.2-4.8-7.4-4.8-12S13 7.2 16 4Z" stroke="#DCEBFF" stroke-width="1.4"/><path d="M7 9.5c2.4 1.3 5.6 2 9 2s6.6-.7 9-2M7 22.5c2.4-1.3 5.6-2 9-2s6.6.7 9 2" stroke="#DCEBFF" stroke-width="1.2"/></svg>`,
    about: `<svg viewBox="0 0 32 32" width="1em" height="1em" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="16" cy="16" r="12" fill="#7C8CF8"/><path d="M16 14v8" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><circle cx="16" cy="10.2" r="1.3" fill="#fff"/></svg>`,
    notepad: `<svg viewBox="0 0 32 32" width="1em" height="1em" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M8 4h12l5 5v17a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" fill="#F3F4F6" stroke="#CBD5E1" stroke-width="1.2"/><path d="M20 4v5h5" fill="#E5E7EB"/><path d="M10 14h12M10 18h12M10 22h7" stroke="#94A3B8" stroke-width="1.4" stroke-linecap="round"/></svg>`,
  };
  const icon = (name) => ICONS[name] || ICONS.files;

  const esc = (s) => String(s).replace(/[&<>\"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','\"':'&quot;',"'":'&#39;' }[c]));

  function isOpen() { return open; }

  function openDesktop() {
    if (open) return;
    open = true;
    desktop.classList.remove('hidden');
    startClock();
    if (!builtIcons) { buildIcons(); builtIcons = true; }
    if (windows.length === 0) {
      openApp('files');
      // small welcome toast-like hint via a second window? no, keep simple
    }
    onOpen?.();
  }

  function closeDesktop() {
    if (!open) return;
    open = false;
    closeStartMenu();
    stopMatrix();
    desktop.classList.add('hidden');
    stopClock();
    onClose?.();
  }

  function startClock() {
    const tick = () => {
      const d = new Date();
      let hr = d.getHours() % 12; if (hr === 0) hr = 12;
      clockEl.textContent = hr + ':' + String(d.getMinutes()).padStart(2,'0') + ' ' + (d.getHours() < 12 ? 'AM' : 'PM');
    };
    tick();
    clockTimer = setInterval(tick, 1000);
  }
  function stopClock() { clearInterval(clockTimer); clockTimer = null; }

  // ---- icons ----
  function buildIcons() {
    // hint
    const hint = document.createElement('div');
    hint.className = 'desk-hint';
    hint.textContent = 'Double-click an icon to open it · E closes the computer';
    surface.appendChild(hint);
    iconsEl.innerHTML = '';
    const list = [
      { app:'files',   name:'My Documents', icon: icon('files') },
      { app:'mail',    name:'Mail',          icon: icon('mail') },
      { app:'missions',name:'Mission Board', icon: icon('browser') },
      { app:'browser', name:'Internet',      icon: icon('browser') },
      { app:'finance', name:'Finance',       icon: icon('notepad') },
      { app:'dashboard',name:'Dashboard',    icon: icon('about') },
      { app:'chat',    name:'Messages',      icon: icon('mail') },
      { app:'term',    name:'Terminal',      icon: icon('term') },
      { app:'settings',name:'Settings',      icon: icon('about') },
      { app:'trash',   name:'Trash',         icon: icon('files') },
      { app:'about',   name:'About PC',      icon: icon('about') },
    ];
    for (const def of list) {
      const tile = document.createElement('div');
      tile.className = 'desk-icon';
      tile.innerHTML = '<div class="icon-glyph">' + def.icon + '</div><div class="icon-label">' + esc(def.name) + '</div>';
      tile.addEventListener('click', (e) => {
        e.stopPropagation();
        iconsEl.querySelectorAll('.desk-icon').forEach((i) => i.classList.remove('selected'));
        tile.classList.add('selected');
      });
      tile.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        openApp(def.app);
      });
      iconsEl.appendChild(tile);
    }
  }

  // ---- windows ----
  const APPS = {
    files:   { title:'My Documents', icon: icon('files'), w:460, h:320, fill: fillFiles },
    mail:    { title:'Mail',         icon: icon('mail'), w:600, h:380, fill: fillMail },
    term:    { title:'Terminal',     icon: icon('term'), w:560, h:360, fill: fillTerm },
    browser: { title:'Internet',     icon: icon('browser'), w:620, h:420, fill: fillBrowser },
    about:   { title:'About This PC',icon: icon('about'), w:380, h:300, fill: fillAbout },
    missions:{ title:'Mission Board', icon: icon('browser'), w:560, h:400, fill: fillMissions },
    finance: { title:'Finance',      icon: icon('notepad'), w:540, h:380, fill: fillFinance },
    chat:    { title:'Messages',     icon: icon('mail'), w:520, h:380, fill: fillChat },
    dashboard:{ title:'Business Dashboard', icon: icon('about'), w:560, h:420, fill: fillDashboard },
    settings:{ title:'Settings', icon: icon('about'), w:460, h:360, fill: fillSettings },
    trash:   { title:'Trash', icon: icon('files'), w:420, h:300, fill: fillTrash },
  };

  function openApp(appId, title, extra) {
    if (appId === 'notepad') { openNotepad(title, extra); return; }
    const def = APPS[appId];
    if (!def) return;
    const existing = windows.find((w) => w.app === appId && !w.minimized);
    if (existing) { restoreWindow(existing); focusWindow(existing); return; }
    openWindow({ app: appId, title: title || def.title, icon: def.icon, w: def.w, h: def.h, fill: def.fill });
  }

  function openNotepad(title, content) {
    openWindow({
      app: 'notepad',
      title: title || 'Notepad',
      icon: icon('notepad'),
      w: 460, h: 340,
      fill(body) { fillNotepad(body, content || ''); },
    });
  }

  function openWindow(def) {
    const w = {
      id: 'w' + (Date.now() + Math.random()).toString(36),
      app: def.app,
      title: def.title,
      icon: def.icon,
      x: def.x ?? (70 + (windows.length % 7) * 26),
      y: def.y ?? (44 + (windows.length % 7) * 22),
      w: def.w ?? 440,
      h: def.h ?? 300,
      minimized: false,
      maximized: false,
      prev: null,
    };

    const el = document.createElement('div');
    el.className = 'desk-win';
    el.style.left = w.x + 'px';
    el.style.top = w.y + 'px';
    el.style.width = w.w + 'px';
    el.style.height = w.h + 'px';

    const bar = document.createElement('div');
    bar.className = 'desk-win-bar';
    const titleEl = document.createElement('div');
    titleEl.className = 'desk-win-title';
    titleEl.innerHTML = '<span class="win-title-icon">' + w.icon + '</span><span class="win-title-text">' + esc(w.title) + '</span>';
    const btns = document.createElement('div');
    btns.className = 'desk-win-btns';
    const minBtn = mkBtn('?', 'Minimize');
    const maxBtn = mkBtn('?', 'Maximize');
    const xBtn = mkBtn('?', 'Close', true);
    btns.append(minBtn, maxBtn, xBtn);
    bar.append(titleEl, btns);

    const body = document.createElement('div');
    body.className = 'desk-win-body';

    el.append(bar, body);
    winEl.appendChild(el);

    w.el = el; w.body = body; w.titleEl = titleEl; w.maxBtn = maxBtn;

    minBtn.addEventListener('click', (e) => { e.stopPropagation(); minimizeWindow(w); });
    maxBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleMax(w); });
    xBtn.addEventListener('click', (e) => { e.stopPropagation(); closeWindow(w); });
    bar.addEventListener('mousedown', (e) => {
      if (e.target.closest('.desk-win-btns')) return;
      startDrag(w, e);
    });
    bar.addEventListener('dblclick', (e) => { if (!e.target.closest('.desk-win-btns')) toggleMax(w); });
    el.addEventListener('mousedown', () => focusWindow(w));

    if (def.fill) def.fill(body, w);
    windows.push(w);
    focusWindow(w);
    renderTaskbar();
    return w;
  }

  function mkBtn(label, title, isClose) {
    const b = document.createElement('button');
    b.className = 'win-btn' + (isClose ? ' win-btn-x' : '');
    b.textContent = label;
    b.title = title;
    return b;
  }

  function focusWindow(w) {
    zCounter += 1;
    w.el.style.zIndex = String(zCounter);
    windows.forEach((x) => x.el.classList.toggle('focused', x === w));
    renderTaskbar();
  }

  function closeWindow(w) {
    const i = windows.indexOf(w);
    if (i >= 0) windows.splice(i, 1);
    w.el.remove();
    if (windows.length) focusWindow(windows[windows.length - 1]);
    renderTaskbar();
  }

  function minimizeWindow(w) {
    w.minimized = true;
    w.el.style.display = 'none';
    renderTaskbar();
  }
  function restoreWindow(w) {
    w.minimized = false;
    w.el.style.display = '';
  }
  function toggleMax(w) {
    if (w.minimized) restoreWindow(w);
    if (w.maximized) {
      w.maximized = false;
      w.el.classList.remove('maximized');
      if (w.prev) {
        w.el.style.left = w.prev.left; w.el.style.top = w.prev.top;
        w.el.style.width = w.prev.width; w.el.style.height = w.prev.height;
      }
    } else {
      w.prev = { left: w.el.style.left, top: w.el.style.top, width: w.el.style.width, height: w.el.style.height };
      w.maximized = true;
      w.el.classList.add('maximized');
      w.el.style.left = '8px'; w.el.style.top = '8px';
      w.el.style.width = 'calc(100% - 16px)';
      w.el.style.height = 'calc(100% - 60px)';
    }
    focusWindow(w);
  }

  function renderTaskbar() {
    taskbar.innerHTML = '';
    for (const w of windows) {
      const b = document.createElement('button');
      const isFocused = !w.minimized && Number(w.el.style.zIndex) === zCounter;
      b.className = 'desk-task' + (isFocused ? ' active' : '') + (w.minimized ? ' minimized' : '');
      b.innerHTML = '<span class="task-icon">' + w.icon + '</span><span class="task-label">' + esc(w.title) + '</span>';
      b.title = w.title;
      b.addEventListener('click', () => {
        if (w.minimized) { restoreWindow(w); focusWindow(w); }
        else if (Number(w.el.style.zIndex) === zCounter) { minimizeWindow(w); }
        else { focusWindow(w); }
      });
      taskbar.appendChild(b);
    }
  }

  // ---- dragging ----
  function startDrag(w, e) {
    if (w.maximized) return;
    focusWindow(w);
    const startX = e.clientX, startY = e.clientY;
    const origX = w.el.offsetLeft, origY = w.el.offsetTop;
    const onMove = (ev) => {
      const r = surface.getBoundingClientRect();
      const maxX = Math.max(0, r.width - w.el.offsetWidth - 6);
      const maxY = Math.max(0, r.height - w.el.offsetHeight - 52);
      const nx = Math.max(0, Math.min(maxX, origX + (ev.clientX - startX)));
      const ny = Math.max(0, Math.min(maxY, origY + (ev.clientY - startY)));
      w.el.style.left = nx + 'px';
      w.el.style.top = ny + 'px';
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  // ---- start menu ----
  function closeStartMenu() { startMenu.classList.add('hidden'); startMenu.innerHTML = ''; }
  function toggleStartMenu() {
    if (startMenu.classList.contains('hidden')) openStartMenu(); else closeStartMenu();
  }
  function openStartMenu() {
    startMenu.classList.remove('hidden');
    startMenu.innerHTML = `
      <div class="sm-head">
        <div class="sm-avatar">${icon('about')}</div>
        <div>
          <div class="sm-name">Alex</div>
          <div class="sm-sub">Northwind Office PC</div>
        </div>
      </div>
      <div class="sm-items">
        <button class="sm-item" data-app="files"><span class="sm-ico">${icon('files')}</span><span>My Documents</span></button>
        <button class="sm-item" data-app="mail"><span class="sm-ico">${icon('mail')}</span><span>Mail</span></button>
        <button class="sm-item" data-app="missions"><span class="sm-ico">${icon('browser')}</span><span>Mission Board</span></button>
        <button class="sm-item" data-app="browser"><span class="sm-ico">${icon('browser')}</span><span>Internet</span></button>
        <button class="sm-item" data-app="finance"><span class="sm-ico">${icon('notepad')}</span><span>Finance</span></button>
        <button class="sm-item" data-app="dashboard"><span class="sm-ico">${icon('about')}</span><span>Dashboard</span></button>
        <button class="sm-item" data-app="chat"><span class="sm-ico">${icon('mail')}</span><span>Messages</span></button>
        <button class="sm-item" data-app="term"><span class="sm-ico">${icon('term')}</span><span>Terminal</span></button>
        <button class="sm-item" data-app="settings"><span class="sm-ico">${icon('about')}</span><span>Settings</span></button>
        <button class="sm-item" data-app="trash"><span class="sm-ico">${icon('files')}</span><span>Trash</span></button>
        <button class="sm-item" data-app="about"><span class="sm-ico">${icon('about')}</span><span>About This PC</span></button>
      </div>
      <div class="sm-foot">
        <button class="sm-item sm-leave" id="smLeave"><span class="sm-ico">??</span><span>Leave desk</span></button>
      </div>`;
    startMenu.querySelectorAll('[data-app]').forEach((btn) => {
      btn.addEventListener('click', () => { openApp(btn.dataset.app); closeStartMenu(); });
    });
    startMenu.querySelector('#smLeave').addEventListener('click', () => { closeStartMenu(); if (onLeave) onLeave(); else closeDesktop(); });
  }

  startBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleStartMenu(); });
  surface.addEventListener('mousedown', (e) => {
    if (!startMenu.classList.contains('hidden') && !startMenu.contains(e.target) && e.target !== startBtn) closeStartMenu();
    if (e.target === surface || e.target === iconsEl) {
      iconsEl.querySelectorAll('.desk-icon').forEach((i) => i.classList.remove('selected'));
    }
  });
  closeBtn.addEventListener('click', (e) => { e.stopPropagation(); closeDesktop(); });

  // ---- apps ----
  function fillFiles(body) {
    const files = [
      { name:'README.txt',        size:'1 KB',  content:"NORTHWIND OFFICE\n\nWelcome to your desk.\n- Coffee is on the left.\n- The meeting room is through the glass door.\n- If the printer jams, walk away slowly.\n\nHave a productive day." },
      { name:'passwords.txt',     size:'1 KB',  content:"DO NOT OPEN\n\n1. password\n2. Password1\n3. admin\n4. (same as 1 but with !)\n\n(note: IT says this is bad. IT is right.)" },
      { name:'Q3_budget.xlsx',    size:'48 KB', content:"Q3 BUDGET (FINAL_v7_REAL_final2)\n\nCoffee supplies ......... $2,400\nSnacks .................. $1,100\nChair that squeaks ...... $0 (ignored)\nPrinter toner ........... $9,999\nActual work ............. $12\n\nTOTAL: please don't ask" },
      { name:'meeting_notes.md',  size:'2 KB',  content:"# Meeting Notes\n\n## Attendees\n- Everyone\n- Someone on mute\n\n## Discussion\n- We should circle back\n- Let's take this offline\n- Synergy\n\n## Action items\n- [ ] Schedule follow-up meeting\n- [ ] Find out what we decided" },
      { name:'todo.txt',          size:'1 KB',  content:"TODO\n[ ] Reply to emails\n[ ] Pretend to work\n[x] Drink coffee\n[ ] Fix the bug\n[ ] Fix the other bug\n[ ] Attend meeting about the meeting" },
    ];
    const wrap = document.createElement('div');
    wrap.className = 'files-app';
    const toolbar = document.createElement('div');
    toolbar.className = 'files-toolbar';
    toolbar.innerHTML = '<span>??</span><span class="files-path">C:\\Users\\Alex\\Documents</span>';
    const list = document.createElement('div');
    list.className = 'files-list';
    const status = document.createElement('div');
    status.className = 'files-status';
    status.textContent = files.length + ' items';

    files.forEach((f) => {
      const row = document.createElement('div');
      row.className = 'file-row';
      row.innerHTML = '<span class="file-icon">' + icon('notepad') + '</span><span class="file-name">' + esc(f.name) + '</span><span class="file-size">' + esc(f.size) + '</span>';
      row.addEventListener('click', () => {
        list.querySelectorAll('.file-row').forEach((r) => r.classList.remove('selected'));
        row.classList.add('selected');
      });
      row.addEventListener('dblclick', () => openApp('notepad', f.name + ' - Notepad', f.content));
      list.appendChild(row);
    });

    wrap.append(toolbar, list, status);
    body.appendChild(wrap);
  }

  function fillNotepad(body, content) {
    const wrap = document.createElement('div');
    wrap.className = 'notepad-app';
    const ta = document.createElement('textarea');
    ta.className = 'notepad-area';
    ta.value = content;
    ta.spellcheck = false;
    const bar = document.createElement('div');
    bar.className = 'notepad-bar';
    bar.textContent = 'Ready';
    ta.addEventListener('input', () => { bar.textContent = ta.value.length + ' characters'; });
    wrap.append(ta, bar);
    body.appendChild(wrap);
  }

  const EMAILS = [
    { from:'boss@northwind.com', subject:'Quick sync?', time:'9:14 AM',
      body:"Hi,\n\nDo you have 5 minutes for a quick sync?\nIt'll only take an hour.\n\nThanks,\nBoss" },
    { from:'it@northwind.com', subject:'RE: Printer is on fire', time:'Yesterday',
      body:"Hello,\n\nHave you tried turning it off and on again?\n\nAlso please stop putting sticky notes on the printer.\nIt does not read them.\n\n- IT" },
    { from:'hr@northwind.com', subject:'Mandatory Fun Day', time:'Yesterday',
      body:"Team!\n\nReminder: attendance at Mandatory Fun Day is mandatory.\nThere will be trust falls and a single pizza.\n\nPlease bring your enthusiasm.\n\nHR" },
    { from:'snacks@northwind.com', subject:'Your vending machine receipt', time:'Mon',
      body:"Thank you for your purchase.\n\n1x Chocolate Bar ........ $2.50\n1x Regret ............... Free\n\nHave a nice day." },
    { from:'noreply@northwind.com', subject:'Password expires in 10 minutes', time:'Mon',
      body:"Your password will expire in 10 minutes.\n\nTo keep your current password, please change your password.\n\nThis is an automated message. Do not reply.\n(We will not read it.)" },
  ];

  function fillMissions(body) {
    const render = () => {
      body.innerHTML='';
      const s = sim ? sim.state : null;
      const wrap = document.createElement('div');
      wrap.className = 'app-scroll';
      const head = document.createElement('div');
      head.style.display='flex'; head.style.justifyContent='space-between'; head.style.alignItems='center'; head.style.marginBottom='10px';
      head.innerHTML = '<div><b>Mission Board</b><div style="font-size:12px;color:#64748b">Accept jobs, then complete them in the right app.</div></div>';
      const refresh = document.createElement('button'); refresh.className='sim-btn'; refresh.textContent='Refresh'; refresh.addEventListener('click', render);
      head.appendChild(refresh);
      const board = document.createElement('div');
      board.className = 'sim-board';
      const missions = (s?.missions||[]).slice().sort((a,b)=> (a.status==='active'?-1:0) - (b.status==='active'?-1:0));
      for (const m of missions) {
        const card = document.createElement('div');
        card.className = 'sim-mission' + (m.status === 'done' ? ' done' : m.status === 'expired' ? ' expired' : '');
        card.innerHTML = '<div class="sim-m-title">' + esc(m.title) + ' <span class="sim-m-app">app: ' + esc(m.app) + '</span></div>'
          + '<div class="sim-m-desc">' + esc(m.desc) + '</div>'
          + '<div class="sim-m-meta">Reward: <b>$' + m.reward + '</b> ? Heat: <b>+' + m.heat + '</b> ? Time: ' + Math.round(m.time) + 's ? Status: <b>' + m.status + '</b></div>'
          + '<div class="sim-m-steps">' + (m.steps || []).map(x => '<div>? ' + esc(x) + '</div>').join('') + '</div>';
        const actions = document.createElement('div'); actions.style.marginTop='8px'; actions.style.display='flex'; actions.style.gap='8px'; actions.style.flexWrap='wrap';
        if (m.status === 'available') {
          const btn = document.createElement('button');
          btn.className = 'sim-btn'; btn.textContent = 'Accept Mission';
          btn.addEventListener('click', () => { sendSim?.('acceptMission', { uid: m.uid }); setTimeout(render, 100); });
          actions.appendChild(btn);
        }
        if (m.status === 'active') {
          const hint = document.createElement('span'); hint.style.fontSize='12px'; hint.style.color='#64748b'; hint.textContent = 'Complete in: ' + m.app;
          actions.appendChild(hint);
          if (m.type === 'chat' || m.type === 'finance') {
            const btn = document.createElement('button'); btn.className='sim-btn'; btn.textContent='Complete here';
            btn.addEventListener('click', ()=>{ sendSim?.('completeMission', { uid:m.uid, proof:m.type }); setTimeout(render,100); });
            actions.appendChild(btn);
          }
        }
        card.appendChild(actions);
        board.appendChild(card);
      }
      wrap.append(head, board);
      body.appendChild(wrap);
    };
    render();
  }

  function fillFinance(body) {
    const render = () => {
      body.innerHTML = '';
      const s = sim ? sim.state : null;
      const wrap = document.createElement('div');
      wrap.className = 'app-scroll';
      const top = document.createElement('div');
      top.style.display = 'flex'; top.style.gap = '8px'; top.style.marginBottom = '10px'; top.style.flexWrap='wrap';
      const cool = document.createElement('button'); cool.className='sim-btn'; cool.textContent='PR cleanup (-$75, -15 heat)';
      cool.addEventListener('click', ()=>{ sendSim?.('coolHeat', {}); setTimeout(render, 120); });
      const refresh = document.createElement('button'); refresh.className='sim-btn'; refresh.textContent='Refresh';
      refresh.addEventListener('click', render);
      top.append(cool, refresh);
      const cards = document.createElement('div');
      cards.className = 'sim-cards';
      const mkCard = (label, value) => {
        const c = document.createElement('div'); c.className = 'sim-card';
        const l = document.createElement('div'); l.className = 'sim-card-label'; l.textContent = label;
        const v = document.createElement('div'); v.className = 'sim-card-val'; v.textContent = value;
        c.append(l, v); return c;
      };
      cards.append(mkCard('Money (fictional)', '$' + Math.floor(s.money)), mkCard('Heat', Math.round(s.heat) + '%'), mkCard('Level', 'Lv ' + s.level), mkCard('XP', String(Math.round(s.xp))), mkCard('Missions completed', String(s.completed)), mkCard('Missions failed', String(s.failed)));
      const effects = [];
      if (s.inventory.includes('coffee2')) effects.push('Coffee: slower focus drain');
      if (s.inventory.includes('plant')) effects.push('Plant: faster heat decay (-5 on buy)');
      if (s.inventory.includes('pc2')) effects.push('Fast PC: +10% payout, faster terminal');
      if (s.inventory.includes('server')) effects.push('Server: +$20 bonus & big jobs unlocked');
      if (s.inventory.includes('chair2')) effects.push('Ergo chair: style points');
      const fx = document.createElement('div');
      fx.style.margin = '10px 0'; fx.style.padding = '10px'; fx.style.background = '#f6f8fb'; fx.style.border = '1px solid #dbe3ef'; fx.style.borderRadius = '10px';
      fx.innerHTML = '<b>Active upgrade effects</b><div style="margin-top:6px;font-size:12px;color:#475569">' + (effects.length ? effects.map(e=>'? '+esc(e)).join('<br>') : 'No upgrades yet. Buy some from the shop below.') + '</div>';

      const shopWrap = document.createElement('div');
      shopWrap.className = 'sim-shop';
      const shopTitle = document.createElement('div'); shopTitle.style.fontWeight='700'; shopTitle.style.margin='12px 0 6px'; shopTitle.textContent='Office Upgrades / Shop';
      shopWrap.appendChild(shopTitle);
      for (const item of s.shop) {
        const row = document.createElement('div'); row.className = 'sim-shop-item';
        row.innerHTML = '<div><b>' + esc(item.name) + '</b><div class="sim-m-desc">' + esc(item.desc) + '</div></div><div>$' + item.cost + '</div>';
        const btn = document.createElement('button');
        btn.className = 'sim-btn';
        btn.textContent = item.owned ? 'Owned' : 'Buy';
        btn.disabled = !!item.owned;
        btn.addEventListener('click', () => { sendSim?.('buy', { id: item.id }); setTimeout(render, 120); });
        row.appendChild(btn);
        shopWrap.appendChild(row);
      }
      const logTitle = document.createElement('div'); logTitle.style.fontWeight='700'; logTitle.style.margin='12px 0 6px'; logTitle.textContent='Activity Log';
      const log = document.createElement('div'); log.className='chat-list'; log.style.maxHeight='180px';
      (s.log||[]).slice(0,12).forEach(entry => { const d=document.createElement('div'); d.className='chat-row'; d.textContent=entry.text; log.appendChild(d); });
      wrap.append(top, cards, fx, shopWrap, logTitle, log);
      body.appendChild(wrap);
    };
    render();
  }

  function fillChat(body) {
    const render = () => {
      body.innerHTML = '';
      const s = sim ? sim.state : null;
      const list = document.createElement('div');
      list.className = 'chat-list';
      for (const m of (s?.chat||[])) {
        const row = document.createElement('div'); row.className = 'chat-row';
        row.innerHTML = '<b>' + esc(m.from) + ':</b> ' + esc(m.text);
        list.appendChild(row);
      }
      list.scrollTop = list.scrollHeight;
      const row = document.createElement('div'); row.style.display='flex'; row.style.gap='8px'; row.style.padding='8px';
      const input = document.createElement('input');
      input.className = 'chat-input';
      input.placeholder = 'Type a message...';
      input.style.flex='1'; input.style.padding='8px'; input.style.borderRadius='8px'; input.style.border='1px solid #ccd';
      const btn = document.createElement('button');
      btn.className = 'sim-btn';
      btn.textContent = 'Send';
      const send = () => { const v=input.value.trim(); if(!v) return; sendSim?.('chat', { text: v, from: 'You' }); input.value=''; setTimeout(render, 120); };
      btn.addEventListener('click', send);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
      const refresh = document.createElement('button'); refresh.className='sim-btn'; refresh.textContent='Refresh'; refresh.addEventListener('click', render);
      row.append(input, btn, refresh);
      body.append(list, row);
      setTimeout(()=>input.focus(), 30);
    };
    render();
  }

  function fillMissions(body) {
    const render = () => {
      body.innerHTML='';
      const s = sim ? sim.state : null;
      const wrap = document.createElement('div');
      wrap.className = 'app-scroll';
      const head = document.createElement('div');
      head.style.display='flex'; head.style.justifyContent='space-between'; head.style.alignItems='center'; head.style.marginBottom='10px';
      head.innerHTML = '<div><b>Mission Board</b><div style="font-size:12px;color:#64748b">Accept jobs, then complete them in the right app.</div></div>';
      const refresh = document.createElement('button'); refresh.className='sim-btn'; refresh.textContent='Refresh'; refresh.addEventListener('click', render);
      head.appendChild(refresh);
      const board = document.createElement('div');
      board.className = 'sim-board';
      const missions = (s?.missions||[]).slice().sort((a,b)=> (a.status==='active'?-1:0) - (b.status==='active'?-1:0));
      for (const m of missions) {
        const card = document.createElement('div');
        card.className = 'sim-mission' + (m.status === 'done' ? ' done' : m.status === 'expired' ? ' expired' : '');
        card.innerHTML = '<div class="sim-m-title">' + esc(m.title) + ' <span class="sim-m-app">app: ' + esc(m.app) + '</span></div>'
          + '<div class="sim-m-desc">' + esc(m.desc) + '</div>'
          + '<div class="sim-m-meta">Reward: <b>$' + m.reward + '</b> ? Heat: <b>+' + m.heat + '</b> ? Time: ' + Math.round(m.time) + 's ? Status: <b>' + m.status + '</b></div>'
          + '<div class="sim-m-steps">' + (m.steps || []).map(x => '<div>? ' + esc(x) + '</div>').join('') + '</div>';
        const actions = document.createElement('div'); actions.style.marginTop='8px'; actions.style.display='flex'; actions.style.gap='8px'; actions.style.flexWrap='wrap';
        if (m.status === 'available') {
          const btn = document.createElement('button');
          btn.className = 'sim-btn'; btn.textContent = 'Accept Mission';
          btn.addEventListener('click', () => { sendSim?.('acceptMission', { uid: m.uid }); setTimeout(render, 100); });
          actions.appendChild(btn);
        }
        if (m.status === 'active') {
          const hint = document.createElement('span'); hint.style.fontSize='12px'; hint.style.color='#64748b'; hint.textContent = 'Complete in: ' + m.app;
          actions.appendChild(hint);
          if (m.type === 'chat' || m.type === 'finance') {
            const btn = document.createElement('button'); btn.className='sim-btn'; btn.textContent='Complete here';
            btn.addEventListener('click', ()=>{ sendSim?.('completeMission', { uid:m.uid, proof:m.type }); setTimeout(render,100); });
            actions.appendChild(btn);
          }
        }
        card.appendChild(actions);
        board.appendChild(card);
      }
      wrap.append(head, board);
      body.appendChild(wrap);
    };
    render();
  }

  function fillFinance(body) {
    const render = () => {
      body.innerHTML = '';
      const s = sim ? sim.state : null;
      const wrap = document.createElement('div');
      wrap.className = 'app-scroll';
      const top = document.createElement('div');
      top.style.display = 'flex'; top.style.gap = '8px'; top.style.marginBottom = '10px'; top.style.flexWrap='wrap';
      const cool = document.createElement('button'); cool.className='sim-btn'; cool.textContent='PR cleanup (-$75, -15 heat)';
      cool.addEventListener('click', ()=>{ sendSim?.('coolHeat', {}); setTimeout(render, 120); });
      const refresh = document.createElement('button'); refresh.className='sim-btn'; refresh.textContent='Refresh';
      refresh.addEventListener('click', render);
      top.append(cool, refresh);
      const cards = document.createElement('div');
      cards.className = 'sim-cards';
      const mkCard = (label, value) => {
        const c = document.createElement('div'); c.className = 'sim-card';
        const l = document.createElement('div'); l.className = 'sim-card-label'; l.textContent = label;
        const v = document.createElement('div'); v.className = 'sim-card-val'; v.textContent = value;
        c.append(l, v); return c;
      };
      cards.append(mkCard('Money (fictional)', '$' + Math.floor(s.money)), mkCard('Heat', Math.round(s.heat) + '%'), mkCard('Level', 'Lv ' + s.level), mkCard('XP', String(Math.round(s.xp))), mkCard('Missions completed', String(s.completed)), mkCard('Missions failed', String(s.failed)));
      const effects = [];
      if (s.inventory.includes('coffee2')) effects.push('Coffee: slower focus drain');
      if (s.inventory.includes('plant')) effects.push('Plant: faster heat decay (-5 on buy)');
      if (s.inventory.includes('pc2')) effects.push('Fast PC: +10% payout, faster terminal');
      if (s.inventory.includes('server')) effects.push('Server: +$20 bonus & big jobs unlocked');
      if (s.inventory.includes('chair2')) effects.push('Ergo chair: style points');
      const fx = document.createElement('div');
      fx.style.margin = '10px 0'; fx.style.padding = '10px'; fx.style.background = '#f6f8fb'; fx.style.border = '1px solid #dbe3ef'; fx.style.borderRadius = '10px';
      fx.innerHTML = '<b>Active upgrade effects</b><div style="margin-top:6px;font-size:12px;color:#475569">' + (effects.length ? effects.map(e=>'? '+esc(e)).join('<br>') : 'No upgrades yet. Buy some from the shop below.') + '</div>';

      const shopWrap = document.createElement('div');
      shopWrap.className = 'sim-shop';
      const shopTitle = document.createElement('div'); shopTitle.style.fontWeight='700'; shopTitle.style.margin='12px 0 6px'; shopTitle.textContent='Office Upgrades / Shop';
      shopWrap.appendChild(shopTitle);
      for (const item of s.shop) {
        const row = document.createElement('div'); row.className = 'sim-shop-item';
        row.innerHTML = '<div><b>' + esc(item.name) + '</b><div class="sim-m-desc">' + esc(item.desc) + '</div></div><div>$' + item.cost + '</div>';
        const btn = document.createElement('button');
        btn.className = 'sim-btn';
        btn.textContent = item.owned ? 'Owned' : 'Buy';
        btn.disabled = !!item.owned;
        btn.addEventListener('click', () => { sendSim?.('buy', { id: item.id }); setTimeout(render, 120); });
        row.appendChild(btn);
        shopWrap.appendChild(row);
      }
      const logTitle = document.createElement('div'); logTitle.style.fontWeight='700'; logTitle.style.margin='12px 0 6px'; logTitle.textContent='Activity Log';
      const log = document.createElement('div'); log.className='chat-list'; log.style.maxHeight='180px';
      (s.log||[]).slice(0,12).forEach(entry => { const d=document.createElement('div'); d.className='chat-row'; d.textContent=entry.text; log.appendChild(d); });
      wrap.append(top, cards, fx, shopWrap, logTitle, log);
      body.appendChild(wrap);
    };
    render();
  }

  function fillChat(body) {
    const s = sim ? sim.state : null;
    const list = document.createElement('div');
    list.className = 'chat-list';
    for (const m of s.chat) {
      const row = document.createElement('div'); row.className = 'chat-row';
      row.innerHTML = '<b>' + esc(m.from) + ':</b> ' + esc(m.text);
      list.appendChild(row);
    }
    const input = document.createElement('input');
    input.className = 'chat-input';
    input.placeholder = 'Type a message...';
    const btn = document.createElement('button');
    btn.className = 'sim-btn';
    btn.textContent = 'Send';
    btn.addEventListener('click', () => { sendSim?.('chat', { text: input.value, from: 'You' }); input.value = ''; });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') btn.click(); });
    body.appendChild(list, btn, input);
  }

  function fillMail(body) {
    const wrap = document.createElement('div');
    wrap.className = 'mail-app';
    const list = document.createElement('div');
    list.className = 'mail-list';
    const view = document.createElement('div');
    view.className = 'mail-view';
    view.innerHTML = '<div class="mail-empty">Select a message to read.</div>';

    const inbox = (sim && sim.state && sim.state.inbox && sim.state.inbox.length) ? sim.state.inbox : EMAILS.map((m,i)=>({id:'legacy'+i, from:m.from, subject:m.subject, body:m.body, time:m.time, kind:'info', read:true}));
    inbox.forEach((m, i) => {
      const row = document.createElement('div');
      row.className = 'mail-row' + (m.read ? '' : ' unread');
      row.innerHTML = '<div class="mail-row-top"><span class="mail-from">' + esc(m.from || '') + '</span><span class="mail-time">' + esc(m.time || '') + '</span></div>'
        + '<div class="mail-subject">' + esc(m.subject || '') + '</div>';
      row.addEventListener('click', () => {
        list.querySelectorAll('.mail-row').forEach((r) => r.classList.remove('selected'));
        row.classList.add('selected');
        if (m.id && sendSim) sendSim('readMail', { id: m.id });
        const mission = sim?.state?.missions?.find(x => x.uid === m.missionUid);
        let actions = '';
        if (mission && mission.status === 'available') actions += '<button class="sim-btn" id="mailAccept">Accept mission</button> ';
        if (mission && mission.status === 'active' && mission.type === 'mail') actions += '<button class="sim-btn" id="mailComplete">Process / Reply (complete)</button> ';
        view.innerHTML = '<div class="mail-head">'
          + '<div class="mail-subj">' + esc(m.subject || '') + '</div>'
          + '<div class="mail-meta">From: ' + esc(m.from || '') + ' &nbsp;?&nbsp; ' + esc(m.time || '') + '</div>'
          + '</div><pre class="mail-body">' + esc(m.body || '') + '</pre>'
          + (actions ? '<div class="mail-actions">' + actions + '</div>' : '');
        const a = view.querySelector('#mailAccept');
        const c = view.querySelector('#mailComplete');
        if (a && mission) a.addEventListener('click', () => { sendSim?.('acceptMission', { uid: mission.uid }); fillMailRefresh(); });
        if (c && mission) c.addEventListener('click', () => { sendSim?.('completeMission', { uid: mission.uid, proof: 'mail' }); fillMailRefresh(); });
      });
      list.appendChild(row);
      if (i === 0) setTimeout(() => row.click(), 0);
    });

    function fillMailRefresh() {
      // re-render list to reflect read/state changes
      const selectedSubject = view.querySelector('.mail-subj')?.textContent || '';
      list.innerHTML = '';
      const inbox2 = (sim && sim.state && sim.state.inbox) ? sim.state.inbox : inbox;
      inbox2.forEach((m, i) => {
        const row = document.createElement('div');
        row.className = 'mail-row' + (m.read ? '' : ' unread');
        row.innerHTML = '<div class="mail-row-top"><span class="mail-from">' + esc(m.from || '') + '</span><span class="mail-time">' + esc(m.time || '') + '</span></div>'
          + '<div class="mail-subject">' + esc(m.subject || '') + '</div>';
        row.addEventListener('click', () => {
          list.querySelectorAll('.mail-row').forEach((r) => r.classList.remove('selected'));
          row.classList.add('selected');
          if (m.id && sendSim) sendSim('readMail', { id: m.id });
          const mission = sim?.state?.missions?.find(x => x.uid === m.missionUid);
          let actions = '';
          if (mission && mission.status === 'available') actions += '<button class="sim-btn" id="mailAccept">Accept mission</button> ';
          if (mission && mission.status === 'active' && mission.type === 'mail') actions += '<button class="sim-btn" id="mailComplete">Process / Reply (complete)</button> ';
          view.innerHTML = '<div class="mail-head">'
            + '<div class="mail-subj">' + esc(m.subject || '') + '</div>'
            + '<div class="mail-meta">From: ' + esc(m.from || '') + ' &nbsp;?&nbsp; ' + esc(m.time || '') + '</div>'
            + '</div><pre class="mail-body">' + esc(m.body || '') + '</pre>'
            + (actions ? '<div class="mail-actions">' + actions + '</div>' : '');
          const a = view.querySelector('#mailAccept');
          const c = view.querySelector('#mailComplete');
          if (a && mission) a.addEventListener('click', () => { sendSim?.('acceptMission', { uid: mission.uid }); fillMailRefresh(); });
          if (c && mission) c.addEventListener('click', () => { sendSim?.('completeMission', { uid: mission.uid, proof: 'mail' }); fillMailRefresh(); });
        });
        list.appendChild(row);
        if ((selectedSubject && m.subject === selectedSubject) || (!selectedSubject && i===0)) setTimeout(()=>row.click(),0);
      });
    }

    wrap.append(list, view);
    body.appendChild(wrap);
  }

  function fillBrowser(body) {
    const wrap = document.createElement('div');
    wrap.className = 'browser-app';
    const bar = document.createElement('div');
    bar.className = 'browser-bar';
    bar.innerHTML = '<span class="browser-dot"></span><span class="browser-url" id="brUrl">https://intranet.northwind.local</span>';
    const page = document.createElement('div');
    page.className = 'browser-page';

    const pages = {
      home: () => {
        const active = (sim?.state?.missions||[]).filter(m=>m.status==='active');
        const browserMission = active.find(m=>m.type==='browser');
        return `
        <div class="br-hero"><div class="br-logo">N</div><div><h2>Northwind Intranet</h2><p>Working together, apart, in meetings.</p></div></div>
        <div class="br-cards">
          <div class="br-card" data-link="missions"><div class="br-card-ico">??</div><div><b>Mission Console</b><p>${browserMission ? 'Active browser mission ready.' : 'Check available jobs.'}</p></div></div>
          <div class="br-card" data-link="market"><div class="br-card-ico">??</div><div><b>Marketplace</b><p>Find fictional listings and leads.</p></div></div>
          <div class="br-card" data-link="site"><div class="br-card-ico">??</div><div><b>Site Manager</b><p>Edit the totally real storefront.</p></div></div>
          <div class="br-card" data-link="news"><div class="br-card-ico">??</div><div><b>Company News</b><p>Q3 results: we still have chairs.</p></div></div>
        </div>`;
      },
      missions: () => {
        const s = sim?.state;
        const list = (s?.missions||[]).filter(m=>m.status==='available' || m.status==='active').map(m=>`
          <div class="br-news-item">
            <b>${esc(m.title)}</b>
            <p>${esc(m.desc)}<br><small>App: ${esc(m.app)} ? Reward: ${m.reward} ? Heat: +${m.heat} ? Status: ${esc(m.status)}</small></p>
            <div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap;">
              ${m.status==='available' ? '<button class="sim-btn" data-act="accept" data-uid="'+esc(m.uid)+'">Accept</button>' : ''}
              ${m.status==='active' && m.type==='browser' ? '<button class="sim-btn" data-act="complete" data-uid="'+esc(m.uid)+'" data-proof="browser">Complete (browser)</button>' : ''}
              ${m.status==='active' && m.type!=='browser' ? '<span style="font-size:12px;color:#64748b">Use the '+esc(m.app)+' app to complete this.</span>' : ''}
            </div>
          </div>`).join('') || '<div class="br-news-item"><b>No missions</b><p>Wait for ops to send a new lead.</p></div>';
        return `<button class="br-back" data-link="home">? Back</button><h2>Mission Console</h2><div class="br-news">${list}</div>`;
      },
      market: () => {
        const active = (sim?.state?.missions||[]).find(m=>m.status==='active' && m.type==='browser');
        return `<button class="br-back" data-link="home">? Back</button><h2>Marketplace</h2>
          <div class="br-news">
            <div class="br-news-item"><b>Listing #NW-2048</b><p>"Slightly used" office printer. Definitely not haunted. $120.</p></div>
            <div class="br-news-item"><b>Listing #NW-3110</b><p>Bulk ergonomic chairs. Only one wobble each.</p></div>
            <div class="br-news-item"><b>Listing #NW-7781</b><p>Premium lead list (fictional). Perfect for totally legitimate outreach.</p>
              ${active ? '<div style="margin-top:8px"><button class="sim-btn" data-act="complete" data-uid="'+esc(active.uid)+'" data-proof="browser">Copy listing ID / Complete research</button></div>' : '<p><small>No active browser mission.</small></p>'}
            </div>
          </div>`;
      },
      site: () => {
        const active = (sim?.state?.missions||[]).find(m=>m.status==='active' && m.type==='browser');
        return `<button class="br-back" data-link="home">? Back</button><h2>Site Manager</h2>
          <div class="br-news">
            <div class="br-news-item"><b>Landing Page</b><p>Headline: "We are definitely a normal company."</p><p><small>Status: needs polish</small></p>
              ${active ? '<div style="margin-top:8px"><button class="sim-btn" data-act="complete" data-uid="'+esc(active.uid)+'" data-proof="browser">Publish changes</button></div>' : '<p><small>No active browser mission.</small></p>'}
            </div>
          </div>`;
      },
      news: () => `<button class="br-back" data-link="home">? Back</button>
        <h2>Company News</h2>
        <div class="br-news">
          <div class="br-news-item"><b>Q3 Results Are In</b><p>We met expectations by lowering them. Great work everyone.</p></div>
          <div class="br-news-item"><b>New Coffee Machine</b><p>The old one has been replaced with a newer one that also doesn't work.</p></div>
          <div class="br-news-item"><b>Office Plant Update</b><p>The plant by the window is still alive. This is our biggest win.</p></div>
        </div>`,
      menu: () => `<button class="br-back" data-link="home">? Back</button>
        <h2>Cafeteria Menu</h2>
        <div class="br-news">
          <div class="br-news-item"><b>Monday</b><p>Pizza. (Yes, still.)</p></div>
          <div class="br-news-item"><b>Tuesday</b><p>Pizza, but confident.</p></div>
          <div class="br-news-item"><b>Wednesday</b><p>Surprise: not pizza. (It's pasta.)</p></div>
          <div class="br-news-item"><b>Thursday</b><p>Leftover pasta, rebranded as "chef's special".</p></div>
          <div class="br-news-item"><b>Friday</b><p>Pizza.</p></div>
        </div>`,
      directory: () => `<button class="br-back" data-link="home">? Back</button>
        <h2>Employee Directory</h2>
        <div class="br-news">
          <div class="br-news-item"><b>Alex</b><p>Junior Desk Jockey ? Seat by the window ? "in a meeting"</p></div>
          <div class="br-news-item"><b>Sam</b><p>Senior Coffee Consumer ? Knows where the good mugs are</p></div>
          <div class="br-news-item"><b>Jordan</b><p>Printer Whisperer ? Has seen things</p></div>
          <div class="br-news-item"><b>Casey</b><p>Meeting Survivor ? Calendar is 97% rectangles</p></div>
        </div>`,
      it: () => `<button class="br-back" data-link="home">? Back</button>
        <h2>IT Helpdesk</h2>
        <div class="br-news">
          <div class="br-news-item"><b>Common fixes</b><p>1. Turn it off and on.<br>2. Unplug it and plug it back in.<br>3. Are you sure it's plugged in?<br>4. It was not plugged in.</p></div>
          <div class="br-news-item"><b>Submit a ticket</b><p>Your ticket number is #4821. Estimated response: 3-5 business days to 3-5 business years.</p></div>
        </div>`,
    };

    function render(pageName) {
      const fn = pages[pageName] || pages.home;
      page.innerHTML = fn();
      page.querySelectorAll('[data-link]').forEach((el) => {
        el.addEventListener('click', () => render(el.dataset.link));
      });
      page.querySelectorAll('[data-act="accept"]').forEach((btn) => {
        btn.addEventListener('click', () => { sendSim?.('acceptMission', { uid: btn.dataset.uid }); render(pageName); });
      });
      page.querySelectorAll('[data-act="complete"]').forEach((btn) => {
        btn.addEventListener('click', () => { sendSim?.('completeMission', { uid: btn.dataset.uid, proof: btn.dataset.proof || 'browser' }); render(pageName); });
      });
      bar.querySelector('#brUrl').textContent = 'https://intranet.northwind.local/' + (pageName === 'home' ? '' : pageName);
    }
    render('home');
    wrap.append(bar, page);
    body.appendChild(wrap);
  }

  function fillDashboard(body) {
    const render = () => {
      body.innerHTML = '';
      const st = sim?.state;
      const wrap = document.createElement('div'); wrap.className='app-scroll';
      const target = 1000 + ((st.level||1)-1)*500;
      const pct = Math.min(100, Math.floor((st.money/target)*100));
      const ach = (st.achievements||[]);
      wrap.innerHTML = '<h2 style="margin:0 0 8px 0">Business Dashboard</h2>'
        + '<div class="sim-cards">'
        + '<div class="sim-card"><div class="sim-card-label">Money</div><div class="sim-card-val">$'+Math.floor(st.money)+'</div></div>'
        + '<div class="sim-card"><div class="sim-card-label">Goal</div><div class="sim-card-val">$'+target+'</div></div>'
        + '<div class="sim-card"><div class="sim-card-label">Heat</div><div class="sim-card-val">'+Math.round(st.heat)+'%</div></div>'
        + '<div class="sim-card"><div class="sim-card-label">Level</div><div class="sim-card-val">Lv '+st.level+'</div></div>'
        + '<div class="sim-card"><div class="sim-card-label">Completed</div><div class="sim-card-val">'+st.completed+'</div></div>'
        + '<div class="sim-card"><div class="sim-card-label">Failed</div><div class="sim-card-val">'+st.failed+'</div></div>'
        + '</div>'
        + '<div style="margin:10px 0 6px;font-size:12px;color:#475569">Progress to goal</div>'
        + '<div style="height:12px;background:#e5e7eb;border-radius:999px;overflow:hidden"><div style="height:100%;width:'+pct+'%;background:linear-gradient(90deg,#e8b25e,#8fd694)"></div></div>'
        + '<div style="margin-top:12px;font-weight:700">Achievements</div>'
        + '<div style="margin-top:6px;font-size:12px;color:#475569">' + (ach.length ? ach.map(a=>'- '+esc(a.name)).join('<br>') : 'No achievements yet. Complete missions to earn some.') + '</div>'
        + '<div style="margin-top:12px;font-weight:700">Progression</div>'
        + '<div style="margin-top:6px;font-size:12px;color:#475569">Level 1: Small office, basic computers.<br>Level 2: Better computers and more missions.<br>Level 3: Hire employees (cosmetic/roleplay for now).<br>Level 4: Expand office space.<br>Level 5: Unlock advanced applications.<br>Level 6: Manage multiple departments.<br>Level 7: Large operation.<br><br><b>Current:</b> Level '+st.level+'</div>';
      const btn = document.createElement('button'); btn.className='sim-btn'; btn.textContent='Refresh'; btn.style.marginTop='10px'; btn.addEventListener('click', render);
      wrap.appendChild(btn);
      body.appendChild(wrap);
    };
    render();
  }

  function fillSettings(body) {
    body.innerHTML = '';
    const wrap = document.createElement('div'); wrap.className='app-scroll';
    wrap.innerHTML = '<h2 style="margin:0 0 8px 0">Settings</h2>'
      + '<div style="font-size:13px;color:#334155;line-height:1.6">'
      + '<p><b>Profile</b><br>Name and appearance are saved locally in this browser.</p>'
      + '<p><b>Controls</b><br>WASD/Arrows move, Shift run, E interact/sit/use PC, V push-to-talk, Esc menu/stand.</p>'
      + '<p><b>Multiplayer</b><br>Host/Join from the main menu. Voice needs HTTPS (mic permission).</p>'
      + '<p><b>Simulation</b><br>Single-player progress is saved locally. Multiplayer uses shared server state.</p>'
      + '</div>';
    const reset = document.createElement('button'); reset.className='sim-btn'; reset.textContent='Reset local sim (single-player)';
    reset.addEventListener('click', ()=>{ try{ localStorage.removeItem('northwind:sim:v1'); }catch{} location.reload(); });
    const note = document.createElement('div'); note.style.marginTop='10px'; note.style.fontSize='12px'; note.style.color='#64748b'; note.textContent='Reset reloads the page and clears local single-player company progress.';
    wrap.append(reset,note);
    body.appendChild(wrap);
  }

  function fillTrash(body) {
    body.innerHTML = '';
    const wrap = document.createElement('div'); wrap.className='app-scroll';
    wrap.innerHTML = '<h2 style="margin:0 0 8px 0">Trash</h2><div id="trashList" style="font-size:13px;color:#334155"></div>';
    const list = wrap.querySelector('#trashList');
    const items = [ {name:'old_invoice_final_FINAL.pdf', size:'12 KB'}, {name:'suspicious_link.txt', size:'1 KB'}, {name:'meeting_notes_draft.md', size:'2 KB'} ];
    function render(){
      list.innerHTML = items.length ? items.map(i=>'<div style="padding:8px 0;border-bottom:1px solid #e5e7eb">[trash] '+esc(i.name)+' <span style="color:#64748b">('+i.size+')</span></div>').join('') : '<div style="color:#64748b">Trash is empty.</div>';
    }
    render();
    const empty = document.createElement('button'); empty.className='sim-btn'; empty.textContent='Empty Trash'; empty.style.marginTop='10px';
    empty.addEventListener('click', ()=>{ items.length=0; render(); });
    wrap.appendChild(empty);
    body.appendChild(wrap);
  }

  function fillAbout(body) {
    body.innerHTML = `
      <div class="about-app">
        <div class="about-logo">${icon('term')}</div>
        <h3>Northwind Office PC</h3>
        <p class="about-ver">Northwind OS v1.0 (definitely real)</p>
        <table class="about-table">
          <tr><td>User</td><td>Alex</td></tr>
          <tr><td>Role</td><td>Junior Desk Jockey</td></tr>
          <tr><td>Computer</td><td>Office-PC-07</td></tr>
          <tr><td>Memory</td><td>16 GB (8 GB used by tabs)</td></tr>
          <tr><td>Uptime</td><td>3 days (forgot to go home)</td></tr>
        </table>
        <p class="about-foot">? Northwind. Please do not turn off the PC.</p>
      </div>`;
  }

  function fillTerm(body) {
    const wrap = document.createElement('div');
    wrap.className = 'term-app';
    const out = document.createElement('div');
    out.className = 'term-out';
    const row = document.createElement('div');
    row.className = 'term-input-row';
    row.innerHTML = '<span class="term-prompt">C:\\Users\\Alex&gt;</span>';
    const input = document.createElement('input');
    input.className = 'term-input';
    input.type = 'text';
    input.spellcheck = false;
    input.autocomplete = 'off';
    row.appendChild(input);
    wrap.append(out, row);
    body.appendChild(wrap);

    const print = (text, cls) => {
      const d = document.createElement('div');
      d.className = 'term-line' + (cls ? ' ' + cls : '');
      d.textContent = text;
      out.appendChild(d);
      out.scrollTop = out.scrollHeight;
    };
    const printHtml = (html) => {
      const d = document.createElement('div');
      d.className = 'term-line';
      d.innerHTML = html;
      out.appendChild(d);
      out.scrollTop = out.scrollHeight;
    };

    print('Northwind Terminal [Version 1.0]', 'dim');
    print('(c) Northwind Corporation. All rights reserved.', 'dim');
    print('');

    const commands = {
      help() {
        print('Available commands:');
        print('  help           - show this help');
        print('  dir            - list files');
        print('  whoami         - current user');
        print('  time           - current time');
        print('  balance        - show company money/heat');
        print('  missions       - list missions');
        print('  accept <n>     - accept mission #n');
        print('  complete <n>   - complete mission #n (terminal type)');
        print('  clean-logs     - scrub the logs (mission)');
        print('  coffee         - important');
        print('  joke           - tells a joke');
        print('  matrix         - ???');
        print('  cls            - clear screen');
        print('  exit           - close terminal');
      },
      dir() {
        print(' Directory of C:\\Users\\Alex\\Documents');
        print('');
        print('  README.txt      passwords.txt    Q3_budget.xlsx');
        print('  meeting_notes.md   todo.txt');
        print('       5 File(s)');
      },
      whoami() { print('northwind\\alex (Junior Desk Jockey)'); },
      time() { print('Current time: ' + new Date().toLocaleTimeString()); },
      date() { print('Current date: ' + new Date().toLocaleDateString()); },
      coffee() { print('Brewing... ERROR: coffee machine is on the other side of the office.'); },
      cls() { out.innerHTML = ''; },
      clear() { out.innerHTML = ''; },
      exit() { const w = windows.find(x => x.body === body.closest('.desk-win-body') ? false : x.body.contains(out)); /* handled below */ },
      joke() {
        const jokes = [
          "Why do programmers prefer dark mode? Because light attracts bugs.",
          "There are 10 kinds of people: those who understand binary and those who don't.",
          "A SQL query walks into a bar, walks up to two tables and asks: 'Can I join you?'",
          "I would tell you a UDP joke, but you might not get it.",
          "!false ? it's funny because it's true.",
        ];
        print(jokes[(Math.random() * jokes.length) | 0]);
      },
      matrix() {
        print('Entering the matrix...', 'green');
        startMatrix();
      },
      'cd': () => print('You are already exactly where you need to be.'),
      'cd ..': () => print('Nice try. There is no escape.'),
      'sudo': () => print('alex is not in the sudoers file. This incident will be reported.'),
      'rm -rf /': () => print("Nice try. Also no."),
      'ping google.com': () => { print('Pinging google.com...'); setTimeout(()=>{ print('Reply from google.com: time=12ms'); print('Reply from google.com: time=11ms'); print('(ok fine, the internet works.)'); }, 250); },
    };

    function run(cmd) {
      const raw = cmd.trim();
      if (!raw) return;
      printHtml('<span class="term-prompt">C:\\Users\\Alex&gt;</span> ' + esc(raw));
      const key = raw.toLowerCase();
      if (key === 'exit' || key === 'quit') {
        const win = windows.find((w) => w.body.contains(out));
        if (win) closeWindow(win);
        return;
      }
      if (key === 'balance') {
        const st = sim?.state;
        if (st) { print('Balance: $' + Math.floor(st.money)); print('Heat: ' + Math.round(st.heat) + '%'); print('Level: ' + st.level + '  XP: ' + st.xp); }
        else print('No sim state.');
        return;
      }
      if (key === 'missions') {
        const list = (sim?.state?.missions || []).filter(m => m.status === 'available' || m.status === 'active');
        if (!list.length) { print('No missions.'); return; }
        list.forEach((m, i) => print((i + 1) + '. [' + m.status + '] ' + m.title + ' (' + m.type + ') $' + m.reward + ' heat+' + m.heat));
        print('Use: accept <n>  or  complete <n>  or  clean-logs');
        return;
      }
      if (key.startsWith('accept ')) {
        const n = parseInt(key.split(/\s+/)[1], 10) - 1;
        const list = (sim?.state?.missions || []).filter(m => m.status === 'available' || m.status === 'active');
        const m = list[n];
        if (!m) { print('Mission not found.'); return; }
        sendSim?.('acceptMission', { uid: m.uid });
        print('Accepted: ' + m.title);
        return;
      }
      if (key.startsWith('complete ')) {
        const n = parseInt(key.split(/\s+/)[1], 10) - 1;
        const list = (sim?.state?.missions || []).filter(m => m.status === 'available' || m.status === 'active');
        const m = list[n];
        if (!m) { print('Mission not found.'); return; }
        if (m.type !== 'terminal') { print('That mission must be completed in the ' + m.app + ' app.'); return; }
        sendSim?.('completeMission', { uid: m.uid, proof: 'terminal' });
        print('Completion submitted: ' + m.title);
        return;
      }
      if (key === 'clean-logs' || key === 'cleanlogs') {
        const m = (sim?.state?.missions || []).find(x => x.status === 'active' && x.type === 'terminal');
        if (!m) { print('No active terminal mission. (Try missions)'); return; }
        const fast = sim?.state?.inventory?.includes('pc2');
        print(fast ? 'Scrubbing logs (turbo PC)...' : 'Scrubbing logs...');
        setTimeout(() => { sendSim?.('completeMission', { uid: m.uid, proof: 'terminal' }); print('Logs scrubbed. Payment pending.'); }, fast ? 120 : 500);
        return;
      }
      if (commands[key]) commands[key]();
      else if (key.startsWith('echo ')) print(raw.slice(5));
      else print("'" + raw.split(/\s+/)[0] + "' is not recognized as a command. Try 'help'.", 'err');
    }

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { run(input.value); input.value = ''; }
      e.stopPropagation(); // don't move the game character
    });
    wrap.addEventListener('mousedown', () => setTimeout(() => input.focus(), 0));
    setTimeout(() => input.focus(), 50);
  }

  // ---- matrix easter egg ----
  function startMatrix() {
    stopMatrix();
    matrixEl.classList.remove('hidden');
    const c = document.createElement('canvas');
    matrixEl.appendChild(c);
    const ctx = c.getContext('2d');
    const resizeM = () => { c.width = matrixEl.clientWidth; c.height = matrixEl.clientHeight; };
    resizeM();
    const cols = () => Math.floor(c.width / 16);
    let drops = Array(cols()).fill(1);
    const chars = '?????????????????????????0123456789ABCDEF';
    let frames = 0;
    const draw = () => {
      if (!matrixHandle) return;
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(0,0,c.width,c.height);
      ctx.fillStyle = '#4ade80';
      ctx.font = '14px monospace';
      const n = cols();
      if (drops.length !== n) drops = Array(n).fill(1);
      for (let i = 0; i < drops.length; i++) {
        const ch = chars[(Math.random() * chars.length) | 0];
        ctx.fillText(ch, i * 16, drops[i] * 16);
        if (drops[i] * 16 > c.height && Math.random() > 0.975) drops[i] = 0;
        drops[i]++;
      }
      frames++;
      if (frames > 260) { stopMatrix(); return; }
      matrixHandle = requestAnimationFrame(draw);
    };
    matrixHandle = requestAnimationFrame(draw);
    matrixEl.addEventListener('click', stopMatrix, { once: true });
  }
  function stopMatrix() {
    if (matrixHandle) { cancelAnimationFrame(matrixHandle); matrixHandle = null; }
    matrixEl.classList.add('hidden');
    matrixEl.innerHTML = '';
  }

  return { open: openDesktop, close: closeDesktop, isOpen };
}
