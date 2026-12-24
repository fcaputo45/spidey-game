/* Logica di gioco: stato condiviso, interfaccia Cacciatore e Centrale Goblin. */
(function () {
  const $ = id => document.getElementById(id);
  const N = 7;
  const PROX = [
    { t: 'LONTANO', c: '#39d353', tick: 1500, bars: 1 },
    { t: 'TI STAI AVVICINANDO', c: '#3ea6ff', tick: 800, bars: 3 },
    { t: 'MOLTO VICINO', c: '#ff9d2e', tick: 360, bars: 5 },
    { t: 'CI SEI QUASI!', c: '#ff4040', tick: 150, bars: 7 }
  ];
  const QUICK = ['Fuochino… 🔥', 'Acqua, acqua! 💧', 'Guarda più in basso 👇', 'Guarda più in alto 👆', 'Cambia stanza! 🚪', 'Non la troverai mai! 😈', 'Tic… tac… 💣', 'Ci sei passato davanti! 👀'];
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const fmt = s => { s = Math.max(0, Math.round(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  const cleanCode = v => (String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)) || 'NATALE';

  const fresh = code => ({
    v: 1, code, seq: 0, phase: 'lobby', cur: 0, found: [0, 0, 0, 0, 0, 0, 0], prox: 0,
    total: 1200, timeLeft: 1200, running: false,
    skin: { style: 'sweep', color: 'acid', target: 'pumpkin', grid: 1, blips: 1, trail: 1 },
    fx: null
  });
  let state = fresh('NATALE'), role = null;
  const count = s => s.found.reduce((a, b) => a + (b ? 1 : 0), 0);
  const hunting = s => s.phase === 'play' && !s.found[s.cur];

  /* ================= NAVIGAZIONE ================= */
  function show(id) { for (const s of ['home', 'hunter', 'master']) $(s).hidden = s !== id; }
  function goHome() { role = null; Net.stop(); stopTick(); show('home'); try { location.hash = ''; } catch (e) {} }
  function enter(r) {
    const code = cleanCode($('codeInput').value); $('codeInput').value = code; store.set('ggpr.code', code);
    role = r; state = fresh(code); Snd.unlock();
    Net.start(code, r);
    try { location.hash = r === 'hunter' ? 'radar' : 'master'; } catch (e) {}
    if (r === 'hunter') initHunter(); else initMaster();
    show(r);
  }
  const qc = (location.search.match(/[?&]c=([A-Za-z0-9]+)/) || [])[1];
  $('codeInput').value = cleanCode(qc || store.get('ggpr.code', 'NATALE'));
  $('goHunter').onclick = () => enter('hunter');
  $('goMaster').onclick = () => enter('master');
  $('hExit').onclick = goHome; $('mExit').onclick = goHome;
  Net.onStatus(() => {
    const l = Net.label();
    $('homeNet').textContent = l + (Net.mode === 'locale' ? ' — demo tra schede dello stesso browser' : Net.live ? ' — pronto per due dispositivi' : '');
    $('hNet').textContent = l; $('mNet').textContent = l;
  });

  /* ================= CACCIATORE ================= */
  let hSeq = -1, hFx = null, hStarted = false, lastSync = 0, tickT = null, tickAt = 0, jamUntil = 0, spinUntil = 0, prevProx = 0, invLeft = 0, firstState = true;
  const canvas = $('radar'), ctx = canvas.getContext('2d');

  function initHunter() {
    hSeq = -1; hFx = null; firstState = true; hStarted = false;
    $('ovCode').textContent = state.code;
    $('ovStart').hidden = false;
    for (const id of ['ovFound', 'ovCount', 'ovWin', 'ovLost']) $(id).hidden = true;
    $('bars').innerHTML = ''; for (let i = 0; i < N; i++) { const b = document.createElement('i'); b.style.height = (30 + i * 11.5) + '%'; $('bars').appendChild(b); }
    $('hStrip').innerHTML = ''; for (let i = 0; i < N; i++) { const im = document.createElement('img'); im.src = 'assets/pumpkin.webp'; im.alt = ''; $('hStrip').appendChild(im); }
    const sn = document.querySelector('.snow'); if (!sn.children.length) for (let i = 0; i < 22; i++) { const f = document.createElement('i'); f.style.cssText = 'left:' + (Math.random() * 100) + '%;animation-duration:' + (6 + Math.random() * 8) + 's;animation-delay:-' + (Math.random() * 10) + 's;opacity:' + (0.2 + Math.random() * 0.5) + ';font-size:' + (8 + Math.random() * 10) + 'px'; f.textContent = '❄'; sn.appendChild(f); }
    renderHunter();
    Net.load().then(s => { if (s && role === 'hunter') onState(s); });
  }
  $('startBtn').onclick = () => { Snd.unlock(); hStarted = true; $('ovStart').hidden = true; Snd.msg(); renderHunter(); schedTick(); };
  $('hMute').onclick = () => { Snd.setMuted(!Snd.muted); $('hMute').textContent = Snd.muted ? '🔇' : '🔊'; };

  Net.onState(s => { if (role === 'hunter') onState(s); else if (role === 'master') onMasterEcho(s); });

  function onState(s) {
    if (typeof s.seq !== 'number') return;
    if (s.seq < hSeq && !(s.phase === 'lobby' && s.seq <= 2)) return;       // vecchio (un reset riparte da 0)
    const same = s.seq === hSeq;
    if (same && Math.abs(s.timeLeft - state.timeLeft) < 3 && s.running === state.running) return; // battito senza novità
    const prev = state; state = s; hSeq = s.seq; lastSync = Date.now();
    if (!same) {
      if (!firstState && s.fx && s.fx.id !== hFx) playFx(s.fx);
      if (s.fx) hFx = s.fx.id;
      if (!firstState && hunting(s) && hunting(prev) && s.prox !== prev.prox && s.cur === prev.cur) {
        Snd.prox(s.prox); toast(s.prox > prev.prox ? '🔥 PIÙ CALDO!' : '❄ PIÙ FREDDO…', s.prox > prev.prox ? 'hot' : 'cold');
        if (s.prox === 3) { Snd.vibrate([80, 60, 80, 60, 200]); jamUntil = Date.now() + 900; say('CI SEI QUASI!!! Non respirare…'); }
      }
      if (!firstState && s.cur !== prev.cur && s.phase === 'play') { toast('ZUCCA N° ' + (s.cur + 1), 'next'); Snd.msg(); }
      if (!firstState && prev.phase !== 'play' && s.phase === 'play') { toast('CACCIA APERTA!', 'next'); Snd.flash(); }
    }
    firstState = false;
    renderHunter(); schedTick();
  }

  function renderHunter() {
    const s = state, c = count(s);
    $('hCountTxt').textContent = c + '/' + N;
    $('hTimerTxt').textContent = fmt(s.timeLeft);
    const frac = s.total ? 1 - s.timeLeft / s.total : 0;
    $('hDanger').style.width = Math.min(100, Math.max(4, frac * 100)) + '%';
    $('hunter').classList.toggle('urgent', s.phase === 'play' && s.timeLeft <= 60);
    [...$('hStrip').children].forEach((im, i) => {
      const src = s.found[i] ? 'assets/pumpkin_done.webp' : 'assets/pumpkin.webp';
      if (im.dataset.s !== src) { im.dataset.s = src; im.src = src; }
      im.className = s.found[i] ? 'done' : (i === s.cur && s.phase === 'play' ? 'cur' : '');
    });
    const h = hunting(s), P = PROX[s.prox] || PROX[0];
    $('proxLabel').textContent = s.phase === 'lobby' ? 'IN ATTESA DEL GOBLIN…' : s.phase === 'play' ? (h ? P.t : 'ZUCCA CONQUISTATA!') : s.phase === 'won' ? 'CASA SALVA!' : 'TEMPO SCADUTO';
    $('proxLabel').style.color = h ? P.c : '#b9f';
    [...$('bars').children].forEach((b, i) => b.className = h && i < P.bars ? 'on b' + i : '');
    $('radarMsg').textContent = s.phase === 'lobby' ? 'In attesa che il Goblin Master avvii la caccia' : (s.phase === 'play' && !h ? 'Aspetta la prossima zucca…' : '');
    $('hunter').dataset.prox = h ? s.prox : -1;
    $('ovWin').hidden = s.phase !== 'won' || !$('ovFound').hidden;
    $('ovLost').hidden = s.phase !== 'lost';
  }

  /* ticchettio che accelera con la vicinanza */
  function stopTick() { clearTimeout(tickT); tickT = null; }
  function schedTick() {
    stopTick();
    if (role !== 'hunter' || !hStarted || !hunting(state)) return;
    const loop = () => {
      if (role !== 'hunter' || !hunting(state)) return;
      tickAt = performance.now(); Snd.tick(state.prox);
      const led = $('led'); led.classList.remove('on'); void led.offsetWidth; led.classList.add('on');
      if (state.prox === 3) Snd.vibrate(40);
      tickT = setTimeout(loop, PROX[state.prox].tick);
    };
    tickT = setTimeout(loop, 250);
  }

  /* timer locale tra un aggiornamento e l'altro */
  setInterval(() => {
    if (role === 'hunter' && state.running && state.phase === 'play' && state.timeLeft > 0) { state.timeLeft--; $('hTimerTxt').textContent = fmt(state.timeLeft); renderHunter(); }
    if (role === 'hunter') $('hNet').classList.toggle('stale', Net.mode !== 'offline' && hSeq >= 0 && Date.now() - lastSync > 9000);
  }, 1000);

  /* animazione radar */
  function frame(t) {
    requestAnimationFrame(frame);
    if (role === 'hunter') {
      const S = Radar.fit(canvas), now = Date.now(), jam = now < jamUntil, h = hunting(state);
      Radar.draw(ctx, S, t * (now < spinUntil ? 9 : 1), { skin: state.skin, prox: h ? state.prox : -1, idle: !h, jam, tickAge: performance.now() - tickAt });
      Radar.target($('target'), { skin: state.skin, prox: h ? state.prox : -1, idle: !h, jam }, t);
      $('jam').style.opacity = jam ? 1 : 0;
    } else if (role === 'master') {
      const c = $('mRadar'), S = Radar.fit(c), h = hunting(state);
      Radar.draw(c.getContext('2d'), S, t, { skin: state.skin, prox: h ? state.prox : 0, idle: false, jam: false });
      Radar.target($('mTarget'), { skin: state.skin, prox: h ? state.prox : 0, idle: false }, t);
    }
  }
  requestAnimationFrame(frame);

  /* ---------- effetti sul telefono del cacciatore ---------- */
  let bubbleT = null, toastT = null;
  function say(text) {
    $('bubbleTxt').textContent = text; const b = $('bubble'); b.hidden = false; b.classList.remove('in'); void b.offsetWidth; b.classList.add('in');
    clearTimeout(bubbleT); bubbleT = setTimeout(() => { b.hidden = true; }, 7000);
  }
  function toast(text, cls) {
    const t = $('toast'); t.textContent = text; t.className = 'toast show ' + (cls || ''); clearTimeout(toastT); toastT = setTimeout(() => { t.className = 'toast'; }, 1500);
  }
  function flash(col, n) { const f = $('flash'); f.style.background = col || '#b6ff5c'; f.style.animation = 'none'; void f.offsetWidth; f.style.animation = 'flash ' + (n || 3) * 0.28 + 's steps(1) 1'; }
  function layer(cls, ms, html) {
    const d = document.createElement('div'); d.className = 'dl ' + cls; if (html) d.innerHTML = html; $('dist').appendChild(d);
    if (ms) setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 600); }, ms);
    return d;
  }
  let cdT = null;
  function playFx(fx) {
    const w = $('radarWrap'), H = $('hunter');
    switch (fx.t) {
      case 'found': {
        stopTick(); Snd.found(); Snd.vibrate([100, 50, 100, 50, 300]); flash('#ffb347', 2);
        $('foundTxt').textContent = count(state) + '/' + N;
        const o = $('ovFound'); o.hidden = false; o.classList.remove('go'); void o.offsetWidth; o.classList.add('go');
        setTimeout(() => { o.hidden = true; renderHunter(); if (state.phase === 'won') win(); }, 3200);
        break;
      }
      case 'laugh': Snd.laugh(); Snd.vibrate([60, 40, 60, 40, 60]); layer('laughface', 1900, '<img src="assets/goblin_laugh.webp" alt="">'); break;
      case 'jam': Snd.jam(); jamUntil = Date.now() + 3500; Snd.vibrate(300); break;
      case 'flash': Snd.flash(); flash('#b6ff5c', 5); w.classList.remove('blink'); void w.offsetWidth; w.classList.add('blink'); break;
      case 'msg': Snd.msg(); Snd.vibrate(80); say(String(fx.text || '').slice(0, 120)); break;
      case 'count': {
        let n = fx.n || 10; const o = $('ovCount'); o.hidden = false; clearInterval(cdT);
        const step = () => { $('cdNum').textContent = n; Snd.alarm(n <= 3); Snd.vibrate(60); o.classList.remove('beat'); void o.offsetWidth; o.classList.add('beat'); if (n-- <= 0) { clearInterval(cdT); o.hidden = true; flash('#ff4040', 3); Snd.laugh(); say('Ti è andata bene… per ora! 😈'); } };
        step(); cdT = setInterval(step, 1000); break;
      }
      case 'boom': Snd.boom(); Snd.vibrate([400, 100, 400]); flash('#ff7b00', 4); break;
      case 'win': break; // gestito dopo l'animazione "found"
      /* ---- distrazioni ---- */
      case 'invade': invade(fx.n || 6); break;
      case 'slime': { Snd.splat(); Snd.vibrate(60); let h = ''; const pick = [1, 2, 3, 4, 6, 7, 8, 9];
        for (let i = 0; i < 5; i++) h += '<img src="assets/slime' + pick[Math.floor(Math.random() * pick.length)] + '.webp" style="left:' + (5 + Math.random() * 55) + '%;top:' + (8 + Math.random() * 55) + '%;--r:' + (Math.random() * 360) + 'deg;animation-delay:' + (i * 0.22) + 's" alt="">';
        layer('slime', 3600, h); for (let i = 1; i < 5; i++) setTimeout(Snd.splat, i * 220); break; }
      case 'slimewall': Snd.splat(); Snd.jam(); layer('slimewall', 4200, '<img src="assets/slime5.webp" alt=""><img src="assets/slime10.webp" alt=""><img src="assets/slime5.webp" alt="">'); break;
      case 'fog': Snd.jam(); layer('fog', 6500, '<i></i><i></i><i></i><i></i><i></i><i></i>'); break;
      case 'spin': Snd.flash(); spinUntil = Date.now() + 5000; w.classList.remove('spin'); void w.offsetWidth; w.classList.add('spin'); setTimeout(() => w.classList.remove('spin'), 5000); break;
      case 'blackout': Snd.boom(); layer('blackout', 4500, '<b>BLACKOUT</b>'); break;
      case 'blizzard': { Snd.jam(); let h = ''; for (let i = 0; i < 60; i++) h += '<i style="left:' + (Math.random() * 100) + '%;animation-duration:' + (0.9 + Math.random() * 1.6) + 's;animation-delay:-' + Math.random() * 2 + 's;font-size:' + (14 + Math.random() * 34) + 'px">❄</i>'; layer('blizzard', 6500, h); break; }
      case 'gifts': { Snd.msg(); const im = ['gift_red', 'gift_purple', 'orn1', 'orn2', 'orn3', 'orn4', 'star', 'candy', 'stocking', 'hat']; let h = ''; for (let i = 0; i < 26; i++) h += '<img src="assets/' + im[i % im.length] + '.webp" style="left:' + (Math.random() * 92) + '%;width:' + (40 + Math.random() * 60) + 'px;animation-duration:' + (1.6 + Math.random() * 2.2) + 's;animation-delay:' + Math.random() * 3 + 's" alt="">'; layer('gifts', 6500, h); break; }
      case 'flip': Snd.laugh(); H.classList.add('flip'); setTimeout(() => H.classList.remove('flip'), 5000); break;
      case 'quake': Snd.boom(); Snd.vibrate([200, 60, 200, 60, 200]); H.classList.remove('quake'); void H.offsetWidth; H.classList.add('quake'); setTimeout(() => H.classList.remove('quake'), 2600); break;
      /* ---- incoraggiamenti ---- */
      case 'bravo': Snd.prox(3); toast('⭐ BRAVO! ⭐', 'next'); layer('stars', 1800, Array.from({ length: 14 }, (_, i) => '<i style="--a:' + (i * 26) + 'deg;--d:' + (30 + Math.random() * 25) + 'vmin">⭐</i>').join('')); break;
      case 'hot': Snd.prox(2); toast('🔥 FUOCO! 🔥', 'hot'); flash('#ff7b00', 2); break;
      case 'cold': Snd.tick(0); toast('🧊 ACQUA… 🧊', 'cold'); flash('#3ea6ff', 2); break;
      case 'hurry': Snd.alarm(true); toast('🏃 SBRIGATI!', 'hot'); Snd.vibrate([80, 40, 80]); break;
    }
  }
  /* mini-gioco: scaccia le facce del Goblin che coprono il radar */
  function invade(n) {
    Snd.laugh(); Snd.vibrate([60, 40, 60]);
    let box = document.querySelector('.dl.invade'); if (!box) { box = layer('invade', 0, '<p>SCACCIA I GOBLIN!</p>'); invLeft = 0; }
    for (let i = 0; i < n; i++) {
      const im = document.createElement('img'); im.src = i % 3 === 2 ? 'assets/goblin_santa.webp' : 'assets/goblin_laugh.webp'; im.alt = 'Goblin';
      const sz = 26 + Math.random() * 18;
      im.style.cssText = 'left:' + (Math.random() * (100 - sz)) + '%;top:' + (12 + Math.random() * 58) + '%;width:' + sz + '%;animation-delay:' + (i * 0.08) + 's,-' + Math.random() * 2 + 's';
      im.onpointerdown = e => {
        e.preventDefault(); if (im.dataset.k) return; im.dataset.k = 1; im.classList.add('pop'); Snd.tick(3); Snd.vibrate(30);
        invLeft--; pushInv(); setTimeout(() => im.remove(), 350);
        if (invLeft <= 0) { box.remove(); toast('RADAR LIBERO!', 'next'); Snd.prox(3); }
      };
      box.appendChild(im); invLeft++;
    }
    pushInv();
  }
  function pushInv() { Net._extra = { inv: invLeft }; }
  function win() {
    stopTick(); $('ovWin').hidden = false; Snd.win(); Snd.vibrate([200, 100, 200, 100, 500]);
    const c = $('confetti'), x = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
    const P = Array.from({ length: 120 }, () => ({ x: Math.random() * c.width, y: -Math.random() * c.height, v: 1 + Math.random() * 3, s: 4 + Math.random() * 7, c: ['#7cff2b', '#c77dff', '#ff9d2e', '#ff4b4b', '#fff', '#ffd23d'][Math.floor(Math.random() * 6)], r: Math.random() * 6 }));
    (function loop() { if ($('ovWin').hidden) return; x.clearRect(0, 0, c.width, c.height); for (const p of P) { p.y += p.v; p.r += 0.1; p.x += Math.sin(p.r) * 1.2; if (p.y > c.height) p.y = -10; x.fillStyle = p.c; x.fillRect(p.x, p.y, p.s, p.s * (0.4 + Math.abs(Math.sin(p.r)) * 0.6)); } requestAnimationFrame(loop); })();
  }

  /* ================= GOBLIN MASTER ================= */
  let mReady = false, hbT = null, notes = [];
  function initMaster() {
    mReady = false; $('mCode').textContent = state.code;
    notes = store.get('ggpr.notes.' + state.code, Array(N).fill(''));
    buildMaster();
    const local = store.get('ggpr.state.' + state.code, null);
    if (local && local.code === state.code) state = local;
    renderMaster();
    Net.load().then(s => { if (role === 'master' && s && s.seq > state.seq) state = s; mReady = true; renderMaster(); if (state.seq > 0) push(false, true); });
    clearInterval(hbT);
    hbT = setInterval(() => {
      if (role !== 'master') return;
      if (state.running && state.phase === 'play') {
        state.timeLeft = Math.max(0, state.timeLeft - 1);
        if (state.timeLeft === 0) { state.phase = 'lost'; state.running = false; act(s => { s.fx = { t: 'boom' }; }); return; }
      }
      hbN++; if (state.seq > 0 && hbN % 2 === 0) push(false, hbN % 10 === 0);   // battito: riallinea chi ha perso un messaggio
      renderMaster(true);
    }, 1000);
  }
  let hbN = 0;
  function push(bump, persist) {
    if (bump) state.seq++;
    store.set('ggpr.state.' + state.code, state);
    Net.publish(state, persist);
  }
  /* ogni comando del Master passa da qui: modifica lo stato, lo pubblica subito */
  function act(fn) {
    Snd.unlock(); fn(state);
    if (state.fx && !state.fx.id) state.fx.id = state.seq + 1;
    push(true, true); renderMaster();
  }
  function fx(t, extra) { act(s => { s.fx = Object.assign({ t }, extra || {}); }); }
  function onMasterEcho(s) { /* un altro Master sulla stessa partita: prevale lo stato più recente */
    if (mReady && s.seq > state.seq) { state = s; renderMaster(); }
  }

  function chips(box, items, cur, on) {
    box.innerHTML = '';
    for (const [k, label] of items) { const b = document.createElement('button'); b.className = 'chip' + (cur(k) ? ' on' : ''); b.textContent = label; b.onclick = () => on(k); box.appendChild(b); }
  }
  function buildMaster() {
    const mp = $('mPumpkins'); mp.innerHTML = '';
    for (let i = 0; i < N; i++) {
      const row = document.createElement('div'); row.className = 'mp';
      const im = document.createElement('img'); im.alt = ''; const n = document.createElement('b'); n.textContent = i + 1;
      const inp = document.createElement('input'); inp.placeholder = 'Dove l\'hai nascosta? (lo vedi solo tu)'; inp.maxLength = 60; inp.value = notes[i] || '';
      inp.oninput = () => { notes[i] = inp.value; store.set('ggpr.notes.' + state.code, notes); };
      const st = document.createElement('span');
      row.append(im, n, inp, st); mp.appendChild(row);
    }
    chips($('mQuick'), QUICK.map(q => [q, q]), () => false, q => fx('msg', { text: q }));
  }
  function renderCfg() {
    const k = state.skin, set = (key, v) => act(s => { s.skin = Object.assign({}, s.skin, { [key]: v }); s.fx = null; });
    chips($('cfgStyle'), Object.entries(Radar.STYLES), x => k.style === x, v => set('style', v));
    chips($('cfgColor'), Object.entries(Radar.COLORS).map(([a, b]) => [a, b.name]), x => k.color === x, v => set('color', v));
    chips($('cfgTarget'), Object.entries(Radar.TARGETS).map(([a, b]) => [a, b.name]), x => k.target === x, v => set('target', v));
    chips($('cfgExtra'), [['grid', 'Griglia'], ['blips', 'Echi'], ['trail', 'Scia']], x => k[x] !== 0, v => set(v, k[v] === 0 ? 1 : 0));
    chips($('cfgDur'), [[600, '10′'], [900, '15′'], [1200, '20′'], [1800, '30′']], x => state.total === +x, v => act(s => { s.total = +v; if (s.phase === 'lobby') s.timeLeft = +v; s.fx = null; }));
  }
  let lastCfg = '';
  function renderMaster(light) {
    const s = state, c = count(s), h = hunting(s);
    $('mTimerTxt').textContent = fmt(s.timeLeft);
    $('mPhase').textContent = { lobby: 'IN ATTESA', play: h ? 'CACCIA ZUCCA ' + (s.cur + 1) : 'ZUCCA ' + (s.cur + 1) + ' PRESA', won: 'VITTORIA ' + c + '/7', lost: 'TEMPO SCADUTO' }[s.phase];
    $('mPhase').dataset.p = s.phase;
    const on = Net.hunterOnline();
    $('mHunter').textContent = on ? 'Cacciatore ✓' : 'Cacciatore assente';
    $('mHunter').classList.toggle('on', on);
    const inv = Net._hunterExtra && Net._hunterExtra.inv;
    $('mInv').textContent = on && inv > 0 ? '👹 Goblin ancora sullo schermo del cacciatore: ' + inv : '';
    $('mPause').textContent = s.running ? '⏸' : '▶';
    $('mProxTxt').textContent = h ? PROX[s.prox].t : '—';
    if (light) return;
    $('mStart').hidden = s.phase !== 'lobby';
    [...$('mPumpkins').children].forEach((row, i) => {
      const stt = s.found[i] ? 'found' : (i === s.cur && s.phase === 'play' ? 'cur' : 'hid');
      row.className = 'mp ' + stt;
      const src = s.found[i] ? 'assets/pumpkin_done.webp' : stt === 'cur' ? 'assets/pumpkin_target.webp' : 'assets/pumpkin.webp';
      const im = row.firstChild; if (im.dataset.s !== src) { im.dataset.s = src; im.src = src; }
      row.lastChild.textContent = { found: 'TROVATA', cur: 'IN RICERCA', hid: 'NASCOSTA' }[stt];
    });
    $('mNext').disabled = !(s.phase === 'play' && s.found[s.cur] && s.cur < N - 1);
    $('mNext').textContent = s.phase === 'play' && s.found[s.cur] && s.cur < N - 1 ? '➜ PROSSIMA ZUCCA (n° ' + (s.cur + 2) + ')' : '➜ PROSSIMA ZUCCA';
    document.querySelectorAll('#mProx [data-prox]').forEach(b => { b.classList.toggle('sel', h && +b.dataset.prox === s.prox); b.disabled = !h; });
    $('mFound').disabled = !h;
    $('master').dataset.phase = s.phase;
    const key = JSON.stringify(s.skin) + s.total; if (key !== lastCfg) { lastCfg = key; renderCfg(); }
    $('mFoot').textContent = Net.mode === 'claude' ? 'Collegamento live attivo: il cacciatore apre questa stessa pagina con il codice ' + s.code + '.' : Net.mode === 'locale' ? 'Modalità demo: funziona solo tra schede dello stesso browser.' : Net.mode === 'mqtt' ? 'Collegamento live attivo: il cacciatore apre lo stesso link con il codice ' + s.code + '.' : 'Nessun collegamento disponibile.';
  }

  $('mStart').onclick = () => act(s => { s.phase = 'play'; s.running = true; s.cur = 0; s.prox = 0; s.timeLeft = s.total; s.fx = null; });
  $('mPause').onclick = () => act(s => { if (s.phase === 'play') s.running = !s.running; s.fx = null; });
  $('mPlus').onclick = () => act(s => { s.timeLeft += 60; if (s.timeLeft > s.total) s.total = s.timeLeft; if (s.phase === 'lost') { s.phase = 'play'; s.running = true; } s.fx = null; });
  $('mMinus').onclick = () => act(s => { s.timeLeft = Math.max(10, s.timeLeft - 60); s.fx = null; });
  document.querySelectorAll('#mProx [data-prox]').forEach(b => b.onclick = () => { if (hunting(state)) act(s => { s.prox = +b.dataset.prox; s.fx = null; }); });
  $('mFound').onclick = () => {
    if (!hunting(state)) return;
    act(s => { s.found[s.cur] = 1; s.fx = { t: 'found' }; if (count(s) === N) { s.phase = 'won'; s.running = false; } });
  };
  $('mNext').onclick = () => { const s = state; if (s.phase === 'play' && s.found[s.cur] && s.cur < N - 1) act(s => { s.cur++; s.prox = 0; s.fx = null; }); };
  const sendMsg = () => { const v = $('mMsg').value.trim(); if (!v) { $('mMsg').focus(); return; } fx('msg', { text: v.slice(0, 120) }); $('mMsg').value = ''; };
  $('mSend').onclick = sendMsg; $('mMsg').onkeydown = e => { if (e.key === 'Enter') sendMsg(); };
  document.querySelectorAll('#master [data-fx]').forEach(b => b.onclick = () => {
    const t = b.dataset.fx;
    if (t === 'msgfocus') { $('mMsg').scrollIntoView({ block: 'center' }); $('mMsg').focus(); return; }
    fx(t, t === 'count' ? { n: 10 } : t === 'invade' ? { n: 6 } : null);
    b.classList.remove('sent'); void b.offsetWidth; b.classList.add('sent');
  });
  $('mDice').onclick = () => { const r = o => { const k = Object.keys(o); return k[Math.floor(Math.random() * k.length)]; }; act(s => { s.skin = { style: r(Radar.STYLES), color: r(Radar.COLORS), target: r(Radar.TARGETS), grid: Math.random() < 0.7 ? 1 : 0, blips: Math.random() < 0.7 ? 1 : 0, trail: 1 }; s.fx = null; }); };
  let resetArm = 0;
  $('mReset').onclick = () => {
    if (Date.now() - resetArm > 3000) { resetArm = Date.now(); $('mReset').textContent = 'Tocca ancora per confermare'; setTimeout(() => { $('mReset').textContent = '↺ NUOVA PARTITA'; }, 3000); return; }
    resetArm = 0; $('mReset').textContent = '↺ NUOVA PARTITA';
    const keep = { skin: state.skin, total: state.total, seq: state.seq };
    state = fresh(state.code); state.skin = keep.skin; state.total = keep.total; state.timeLeft = keep.total; state.seq = keep.seq;
    push(true, true); renderMaster();
  };

  /* apertura diretta da link: #radar / #master */
  const hsh = (location.hash || '').replace('#', '');
  if (hsh === 'radar' || hsh === 'master') { /* serve comunque un tocco per l'audio: si resta sulla home con il ruolo evidenziato */ $(hsh === 'radar' ? 'goHunter' : 'goMaster').classList.add('hint'); }
  Net._status();
  window.__gg = { get state() { return state; }, get role() { return role; } };
})();
