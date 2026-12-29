/* Collegamento tra Goblin Master e Cacciatore.
   Lo stato di gioco è un unico oggetto JSON "assoluto" pubblicato dal Master.
   Trasporti (si attivano da soli in base a dove gira la pagina):
   1. CLAUDE  – pagina pubblicata su claude.ai: stanza live (room) + documento salvato (db).
                Funziona tra dispositivi diversi che aprono la pagina con un account Claude.
   2. LOCALE  – BroadcastChannel + localStorage: solo schede dello STESSO browser (demo).
   3. MQTT    – sito pubblico fuori da Claude: broker MQTT gratuiti, nessun account.
   Per sostituire il servizio realtime basta aggiungere un adattatore con
   { publish(state), ping(info) } che chiami Net._in(state) e Net._peer(info). */
(function () {
  const Net = {
    code: 'NATALE', role: null, mode: 'offline', live: false,
    _onState: () => {}, _onPeers: () => {}, _onStatus: () => {},
    _adapters: [], _hunterSeen: 0, _masterSeen: 0,
    onState(f) { this._onState = f; }, onPeers(f) { this._onPeers = f; }, onStatus(f) { this._onStatus = f; },
    _in(s) { if (s && typeof s === 'object' && s.code === this.code && s.v === 2 && Array.isArray(s.st)) this._onState(s); },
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
      this.mode = names.includes('claude') ? 'claude' : names.includes('mqtt') ? 'mqtt' : names.includes('locale') ? 'locale' : 'offline';
      this.live = this.mode === 'claude' || this.mode === 'mqtt';
      this._onStatus(this.mode);
    },
    label() {
      return { claude: '🟢 LIVE', mqtt: '🟢 LIVE', locale: '🟠 Solo questo browser', offline: '🔴 Non collegato' }[this.mode];
    },
    start(code, role) {
      this.code = code; this.role = role;
      for (const a of this._adapters) { try { a.join && a.join(); } catch (e) {} }
      clearInterval(this._pingT);
      const ping = () => { for (const a of this._adapters) { try { a.ping && a.ping(Object.assign({ code: this.code, role: this.role }, this._extra || {})); } catch (e) {} } };
      ping(); this._pingT = setInterval(ping, 2000);
    },
    pingNow() { for (const a of this._adapters) { try { a.ping && this.role && a.ping(Object.assign({ code: this.code, role: this.role }, this._extra || {})); } catch (e) {} } },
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
    a.ping = p => { if (room) { try { room.presence({ role: p.role, code: p.code, inv: p.inv || 0, help: p.help || 0, gid: p.gid || '' }).catch(() => {}); } catch (e) {} } };
    a.join = sub;
    a.load = async () => {
      if (!db) return null;
      const snap = await Promise.race([db.doc(docPath()).get(), new Promise(r => setTimeout(() => r(null), 6000))]);
      if (snap && snap.exists) { const d = snap.data(); return d && d.json ? JSON.parse(d.json) : null; }
      return null;
    };
    Net._adapters.unshift(a);
    const scanPeers = peers => { for (const p of peers || []) { if (!p.sameTab && p.presence) Net._peer({ role: p.presence.role, code: p.presence.code, inv: p.presence.inv, help: p.presence.help, gid: p.presence.gid }); } };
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

  /* ---------- 3. MQTT (sito pubblico fuori da Claude: nessun account) ----------
     Broker pubblici gratuiti via WebSocket sicuro. Lo stato è pubblicato "retained":
     chi entra dopo o ricarica lo riceve subito. Tre broker in parallelo per ridondanza.
     Il codice partita fa da chiave: chi non lo conosce non vede la partita. */
  (function () {
    const inClaude = !!(window.claude && window.claude.use);
    if (inClaude || !window.mqtt || !/^https?:$/.test(location.protocol)) return;
    const BROKERS = window.GG_BROKERS || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
    const a = { name: 'mqtt', ok: false };
    const base = () => 'ggpr-radar/v1/' + Net.code.toLowerCase();
    let clients = [], lastState = null, waiters = [], subBase = null;
    const refresh = () => { a.ok = clients.some(c => c.connected); Net._status(); };
    const subscribe = c => { if (c.connected && Net.role) c.subscribe(base() + '/#', { qos: 1 }); };
    const connect = () => {
      if (clients.length) return;
      clients = BROKERS.map(url => {
        const c = window.mqtt.connect(url, { clientId: 'ggpr_' + Math.random().toString(16).slice(2, 12), clean: true, keepalive: 20, reconnectPeriod: 1500, connectTimeout: 8000 });
        c.on('connect', () => { subscribe(c); refresh(); if (Net.role === 'master' && lastState) c.publish(base() + '/state', JSON.stringify(lastState), { qos: 1, retain: true }); });
        c.on('close', refresh); c.on('offline', refresh); c.on('error', () => {});
        c.on('message', (topic, payload) => {
          let m; try { m = JSON.parse(payload.toString()); } catch (e) { return; }
          if (topic === base() + '/state') { waiters.splice(0).forEach(w => w(m)); Net._in(m); }
          else if (topic.indexOf(base() + '/peer/') === 0) { if (m.id !== me) Net._peer(m); }
        });
        return c;
      });
    };
    const me = Math.random().toString(36).slice(2);
    a.join = () => {
      connect();
      if (subBase && subBase !== base()) clients.forEach(c => { try { c.unsubscribe(subBase + '/#'); } catch (e) {} });
      subBase = base(); lastState = null; clients.forEach(subscribe);
    };
    a.publish = (s, persist) => {
      lastState = s; const body = JSON.stringify(s);
      clients.forEach(c => { if (c.connected) c.publish(base() + '/state', body, { qos: persist ? 1 : 0, retain: true }); });
    };
    a.ping = p => { if (!p.role) return; const body = JSON.stringify(Object.assign({ id: me }, p)); clients.forEach(c => { if (c.connected) c.publish(base() + '/peer/' + p.role, body, { qos: 0 }); }); };
    a.load = () => new Promise(res => { waiters.push(res); setTimeout(() => res(null), 3500); });
    Net._adapters.unshift(a);
    connect();
  })();

  setTimeout(() => Net._status(), 0);
})();
