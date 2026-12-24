/* Collegamento tra Goblin Master e Cacciatore.
   Lo stato di gioco è un unico oggetto JSON "assoluto" pubblicato dal Master.
   Trasporti (si attivano da soli in base a dove gira la pagina):
   1. CLAUDE  – pagina pubblicata su claude.ai: stanza live (room) + documento salvato (db).
                Funziona tra dispositivi diversi che aprono la pagina con un account Claude.
   2. LOCALE  – BroadcastChannel + localStorage: solo schede dello STESSO browser (demo).
   3. NTFY    – sito statico fuori da Claude (es. GitHub Pages): pub/sub gratuito ntfy.sh.
                Sperimentale: non collaudato tra dispositivi reali.
   Per sostituire il servizio realtime basta aggiungere un adattatore con
   { publish(state), ping(info) } che chiami Net._in(state) e Net._peer(info). */
(function () {
  const Net = {
    code: 'NATALE', role: null, mode: 'offline', live: false,
    _onState: () => {}, _onPeers: () => {}, _onStatus: () => {},
    _adapters: [], _hunterSeen: 0, _masterSeen: 0,
    onState(f) { this._onState = f; }, onPeers(f) { this._onPeers = f; }, onStatus(f) { this._onStatus = f; },
    _in(s) { if (s && typeof s === 'object' && s.code === this.code && Array.isArray(s.found)) this._onState(s); },
    _peer(p) {
      if (!p || p.code !== this.code) return;
      if (p.role === 'hunter') { this._hunterSeen = Date.now(); this._hunterExtra = p; }
      if (p.role === 'master') this._masterSeen = Date.now();
    },
    hunterOnline() { return Date.now() - this._hunterSeen < 6000; },
    masterOnline() { return Date.now() - this._masterSeen < 6000; },
    publish(state, persist) { for (const a of this._adapters) { try { a.publish(state, persist); } catch (e) {} } },
    _status() {
      const names = this._adapters.filter(a => a.ok).map(a => a.name);
      this.mode = names.includes('claude') ? 'claude' : names.includes('ntfy') ? 'ntfy' : names.includes('locale') ? 'locale' : 'offline';
      this.live = this.mode === 'claude' || this.mode === 'ntfy';
      this._onStatus(this.mode);
    },
    label() {
      return { claude: '🟢 LIVE', ntfy: '🟡 LIVE (ntfy)', locale: '🟠 Solo questo browser', offline: '🔴 Non collegato' }[this.mode];
    },
    start(code, role) {
      this.code = code; this.role = role;
      for (const a of this._adapters) { try { a.join && a.join(); } catch (e) {} }
      clearInterval(this._pingT);
      const ping = () => { for (const a of this._adapters) { try { a.ping && a.ping(Object.assign({ code: this.code, role: this.role }, this._extra || {})); } catch (e) {} } };
      ping(); this._pingT = setInterval(ping, 2000);
    },
    stop() { clearInterval(this._pingT); this.role = null; for (const a of this._adapters) { try { a.ping && a.ping({ code: this.code, role: null }); } catch (e) {} } },
    /* legge lo stato salvato (per chi entra dopo o ricarica) */
    async load() {
      for (const a of this._adapters) { if (a.load) { try { const s = await a.load(); if (s && s.code === this.code) return s; } catch (e) {} } }
      return null;
    }
  };
  window.Net = Net;

  /* ---------- 2. LOCALE ---------- */
  (function () {
    const a = { name: 'locale', ok: false };
    let bc = null;
    try { bc = new BroadcastChannel('ggpr'); a.ok = true; } catch (e) {}
    const key = () => 'ggpr:' + Net.code;
    if (bc) bc.onmessage = e => { const m = e.data || {}; if (m.k === 's') Net._in(m.s); else if (m.k === 'p') Net._peer(m.p); };
    a.publish = (s, persist) => { bc && bc.postMessage({ k: 's', s }); if (persist) { try { localStorage.setItem(key(), JSON.stringify(s)); } catch (e) {} } };
    a.ping = p => { bc && bc.postMessage({ k: 'p', p }); };
    a.load = async () => { try { return JSON.parse(localStorage.getItem(key()) || 'null'); } catch (e) { return null; } };
    Net._adapters.push(a);
  })();

  /* ---------- 1. CLAUDE (room + db) ---------- */
  (function () {
    if (!(window.claude && typeof window.claude.use === 'function')) return;
    const a = { name: 'claude', ok: false };
    let room = null, db = null, unsub = null, writing = false, pending = null;
    const docPath = () => 'games/' + Net.code.toLowerCase();
    const sub = () => {
      if (!db) return;
      if (unsub) { try { unsub(); } catch (e) {} }
      try {
        unsub = db.doc(docPath()).onSnapshot(snap => {
          if (snap && snap.exists) { const d = snap.data(); if (d && d.json) { try { Net._in(JSON.parse(d.json)); } catch (e) {} } }
        }, () => {});
      } catch (e) {}
    };
    const flush = async () => {
      if (writing || !pending || !db) return;
      writing = true; const s = pending; pending = null;
      try { await db.doc(docPath()).set({ json: JSON.stringify(s), seq: s.seq, at: Date.now() }); } catch (e) {}
      writing = false; if (pending) flush();
    };
    a.publish = (s, persist) => {
      if (room) { try { room.emit('s', s).catch(() => {}); } catch (e) {} }
      if (db && persist) { pending = s; flush(); }
    };
    a.ping = p => { if (room) { try { room.presence({ role: p.role, code: p.code, inv: p.inv || 0 }).catch(() => {}); } catch (e) {} } };
    a.join = sub;
    a.load = async () => {
      if (!db) return null;
      const snap = await Promise.race([db.doc(docPath()).get(), new Promise(r => setTimeout(() => r(null), 6000))]);
      if (snap && snap.exists) { const d = snap.data(); return d && d.json ? JSON.parse(d.json) : null; }
      return null;
    };
    Net._adapters.unshift(a);
    const scanPeers = peers => { for (const p of peers || []) { if (!p.sameTab && p.presence) Net._peer({ role: p.presence.role, code: p.presence.code, inv: p.presence.inv }); } };
    window.claude.use('room').then(r => {
      if (!r) return;
      room = r;
      r.on('s', m => { if (!m.sameTab) Net._in(m.data); }, () => {});
      r.onPeers(c => scanPeers(c.peers), () => {});
      setInterval(() => { try { scanPeers(r.peers()); } catch (e) {} }, 2000);
      r.onConnection(c => { a.ok = !!(c || db); Net._status(); }, () => {});
      if (Net.role) a.ping({ code: Net.code, role: Net.role });
    }).catch(() => {});
    window.claude.use('db').then(d => {
      if (!d) return;
      db = d; a.ok = true; Net._status();
      if (Net.role) sub();
    }).catch(() => {});
  })();

  /* ---------- 3. NTFY (solo fuori da Claude, su sito https) ---------- */
  (function () {
    const inClaude = !!(window.claude && window.claude.use);
    const want = /[?&]rt=ntfy/.test(location.search) || (!inClaude && location.protocol === 'https:');
    if (!want || inClaude) return;
    const a = { name: 'ntfy', ok: false };
    const me = Math.random().toString(36).slice(2);
    let es = null, last = null;
    const topic = () => 'ggpr-radar-' + Net.code.toLowerCase();
    const post = o => fetch('https://ntfy.sh/' + topic(), { method: 'POST', body: JSON.stringify(Object.assign({ me }, o)) }).catch(() => {});
    a.join = () => {
      if (es) es.close();
      es = new EventSource('https://ntfy.sh/' + topic() + '/sse');
      es.onopen = () => { a.ok = true; Net._status(); };
      es.onerror = () => { a.ok = false; Net._status(); };
      es.onmessage = e => {
        try {
          const m = JSON.parse(JSON.parse(e.data).message);
          if (m.me === me) return;
          if (m.k === 's') Net._in(m.s); else if (m.k === 'p') Net._peer(m.p); else if (m.k === 'q' && last && Net.role === 'master') post({ k: 's', s: last });
        } catch (err) {}
      };
      if (Net.role === 'hunter') setTimeout(() => post({ k: 'q' }), 800);
    };
    a.publish = s => { last = s; post({ k: 's', s }); };
    let n = 0;
    a.ping = p => { if (n++ % 2 === 0) post({ k: 'p', p }); };
    Net._adapters.push(a);
  })();

  setTimeout(() => Net._status(), 0);
})();
