/* Logica di gioco: stanza, preparazione, stato condiviso, Cacciatore e plancia del Goblin Master. */
(function () {
  const $ = id => document.getElementById(id);
  const MAXN = 12;
  const PROX = [
    { t: 'LONTANO', c: '#39d353', tick: 1500, bars: 1 },
    { t: 'TI STAI AVVICINANDO', c: '#3ea6ff', tick: 800, bars: 3 },
    { t: 'MOLTO VICINO', c: '#ff9d2e', tick: 360, bars: 5 },
    { t: 'CI SEI QUASI!', c: '#ff4040', tick: 150, bars: 7 }
  ];
  /* Temi: solo preimpostazioni. Tutto ciò che impostano resta modificabile dal Master. */
  const THEMES = {
    halloween: { name: '🎃 Halloween', title: 'Caccia alle zucche', word: 'Zucca', icons: ['a:pumpkin'], atmo: 'embers', color: 'acid', gob: 'goblin', face: 'goblin_face', endImg: 'casa_salva', win: 'La casa è salva. Il Goblin è sconfitto!' },
    natale: { name: '🎄 Natale', title: 'Caccia ai regali', word: 'Regalo', icons: ['a:gift_purple', 'a:gift_red', 'a:orn1', 'a:orn2', 'a:orn3', 'a:orn4', 'a:star', 'a:hat', 'a:candy', 'a:stocking'], atmo: 'snow', color: 'ice', gob: 'goblin_santa', face: 'goblin_laugh', endImg: 'buon_natale', win: 'Buon Natale! Il Goblin è rimasto a mani vuote.' },
    classica: { name: '🗝 Classica', title: 'Caccia al tesoro', word: 'Tesoro', icons: ['e:🎁', 'e:🔑', 'e:💎', 'e:🧸', 'e:📦', 'e:🍬', 'e:🪙', 'e:👑'], atmo: 'none', color: 'gold', gob: 'goblin', face: 'goblin_face', endImg: '', win: 'Hai trovato tutto. Il Goblin è sconfitto!' }
  };
  const QUICK = ['Fuochino… 🔥', 'Acqua, acqua! 💧', 'Guarda più in basso 👇', 'Guarda più in alto 👆', 'Cambia stanza! 🚪', 'Torna indietro ↩', 'Ci sei passato davanti! 👀', 'Non lo troverai mai! 😈', 'Tic… tac… 💣'];
  const HELP = {
    room: ['Codice stanza', 'Il codice è il nome della vostra stanza privata. I due telefoni si collegano solo se hanno lo STESSO codice.\n\nA ogni apertura ne viene creato uno nuovo: uno dei due lo tiene e lo dice all\'altro, che lo scrive al posto del suo.'],
    theme: ['Tema', 'Il tema imposta in un colpo solo nome della caccia, icone degli oggetti, atmosfera e colore del radar.\n\nDopo averlo scelto puoi comunque cambiare ogni singola cosa.'],
    items: ['Oggetti da trovare', 'Scegli quanti oggetti nascondere con − e +.\n\nPer ognuno tocca l\'icona per cambiarla e scrivi un nome: il cacciatore vedrà "CERCA: nome" sul radar.'],
    time: ['Tempo', 'Totale: un unico conto alla rovescia per tutta la caccia; se finisce, la partita termina.\n\nPer oggetto: ogni oggetto ha il suo tempo; se scade quell\'oggetto è perso e si passa al prossimo.\n\nSenza tempo: nessuna fretta, si conta solo quanto ci mettete.'],
    diff: ['Distrazioni', 'Decide quanto sono fastidiosi i disturbi che mandi (slime, nebbia, invasione di Goblin…).\n\nFacile: brevi e leggeri. Normale: come da manuale. Cattivo: più lunghi e più Goblin da scacciare.'],
    hints: ['Aiuti', 'Il cacciatore ha un pulsante "Chiedi aiuto" con un numero limitato di richieste.\n\nQuando lo usa tu ricevi un avviso e gli mandi un indizio con un messaggio. Con il punteggio attivo ogni aiuto costa 20 punti.'],
    score: ['Punteggio', 'Ogni oggetto trovato vale 100 punti, più un bonus fino a 120 punti se viene trovato in fretta (1 punto per ogni secondo risparmiato sotto i 2 minuti).\n\nOgni aiuto richiesto toglie 20 punti.'],
    order: ['Ordine libero', 'Tocca un oggetto per farlo cercare subito: non c\'è un ordine obbligato.\n\n"Prossimo" passa al successivo non ancora trovato.']
  };
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const sess = { get(k, d) { try { const v = sessionStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const fmt = s => { s = Math.max(0, Math.round(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  const rid = n => Array.from({ length: n }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
  const cleanCode = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  const inClaude = !!(window.claude && window.claude.use);

  /* ---------- pop-up ---------- */
  function modal(title, body, btns) {
    $('modalTitle').textContent = title;
    const b = $('modalBody'); b.textContent = '';
    if (typeof body === 'string') body.split('\n\n').forEach(p => { const e = document.createElement('p'); e.textContent = p; b.appendChild(e); }); else if (body) b.appendChild(body);
    const bb = $('modalBtns'); bb.textContent = '';
    (btns || [{ t: 'HO CAPITO' }]).forEach((x, i) => { const e = document.createElement('button'); e.textContent = x.t; e.className = x.cls || (i === 0 ? 'pri' : ''); e.onclick = () => { $('modal').hidden = true; x.fn && x.fn(); }; bb.appendChild(e); });
    $('modal').hidden = false;
  }
  document.addEventListener('click', e => { const q = e.target.closest('[data-help]'); if (q) { e.preventDefault(); e.stopPropagation(); const h = HELP[q.dataset.help]; if (h) modal(h[0], h[1]); } });

  /* ---------- stato ---------- */
  const defItems = (th, n) => Array.from({ length: n }, (_, i) => ({ n: THEMES[th].word + ' ' + (i + 1), i: THEMES[th].icons[i % THEMES[th].icons.length] }));
  const defCfg = () => ({ theme: 'halloween', title: THEMES.halloween.title, items: defItems('halloween', 7), rules: { time: 'total', total: 1200, each: 180, diff: 1, hints: 3, score: 1 }, skin: { style: 'sweep', color: 'acid', grid: 1, blips: 1, trail: 1 } });
  function loadCfg() {
    const c = store.get('ggpr.cfg2', null), d = defCfg();
    if (!c || !THEMES[c.theme] || !Array.isArray(c.items) || !c.items.length) return d;
    return { theme: c.theme, title: String(c.title || d.title).slice(0, 30), items: c.items.slice(0, MAXN).map(x => ({ n: String(x.n || '').slice(0, 24), i: String(x.i || 'a:pumpkin') })), rules: Object.assign(d.rules, c.rules || {}), skin: Object.assign(d.skin, c.skin || {}) };
  }
  const fresh = code => {
    const c = loadCfg(), n = c.items.length, z = () => Array(n).fill(0);
    return { v: 2, code, gid: rid(6), seq: 0, phase: 'lobby', res: '', title: c.title, theme: c.theme, items: c.items, st: z(), el: z(), ex: z(), pts: z(), cur: 0, prox: 0, rules: c.rules, t: c.rules.time === 'total' ? c.rules.total : c.rules.time === 'each' ? c.rules.each : 0, elapsed: 0, running: false, score: 0, helpUsed: 0, skin: c.skin, fx: null };
  };
  let state = fresh('----'), role = null;
  const N = s => s.items.length;
  const count = s => s.st.reduce((a, b) => a + (b === 1 ? 1 : 0), 0);
  const hunting = s => s.phase === 'play' && s.cur >= 0 && s.st[s.cur] === 0;
  const theme = s => THEMES[s.theme] || THEMES.halloween;
  const item = (s, i) => s.items[i] || { n: '', i: 'a:pumpkin' };
  const clockBase = s => s.rules.time === 'total' ? s.rules.total : s.rules.time === 'each' ? s.rules.each + (s.ex[s.cur] || 0) : 0;
  const DIFF = s => [0.6, 1, 1.5][s.rules.diff] || 1;
  function setFace(img, s) { const f = theme(s).face; img.src = 'assets/' + f + '.webp'; img.classList.toggle('round', f === 'goblin_face'); }

  /* ================= HOME / STANZA ================= */
  function show(id) { for (const s of ['home', 'hunter', 'master']) $(s).hidden = s !== id; }
  function goHome() { role = null; Net.stop(); stopTick(); show('home'); try { location.hash = ''; } catch (e) {} }
  function enter(r) {
    const code = cleanCode($('codeInput').value);
    if (code.length < 3) { modal('Codice troppo corto', 'Il codice stanza deve avere almeno 3 lettere o numeri.', [{ t: 'OK', fn: () => $('codeInput').focus() }]); return; }
    $('codeInput').value = code; sess.set('ggpr.code', code);
    role = r; state = fresh(code); Snd.unlock();
    Net.start(code, r);
    try { location.hash = r === 'hunter' ? 'radar' : 'master'; } catch (e) {}
    if (r === 'hunter') initHunter(); else initMaster();
    show(r);
  }
  const qc = cleanCode((location.search.match(/[?&]c=([A-Za-z0-9]+)/) || [])[1]);
  const kept = cleanCode(sess.get('ggpr.code', ''));
  $('codeInput').value = qc || kept || rid(5);
  $('codeInput').oninput = () => { $('codeInput').value = cleanCode($('codeInput').value); };
  $('codeNew').onclick = () => { $('codeInput').value = rid(5); };
  $('goHunter').onclick = () => enter('hunter');
  $('goMaster').onclick = () => enter('master');
  $('hExit').onclick = goHome; $('mExit').onclick = goHome;
  $('copyLink').hidden = inClaude;
  $('copyLink').onclick = () => {
    const url = location.origin + location.pathname + '?c=' + (cleanCode($('codeInput').value) || rid(5));
    const done = () => { $('copyLink').textContent = '✓ Link copiato: incollalo al tuo amico'; setTimeout(() => { $('copyLink').textContent = '🔗 Copia il link di questa stanza'; }, 3000); };
    const fail = () => { const p = document.createElement('p'); p.className = 'sel'; p.textContent = url; modal('Link della stanza', p); };
    try { navigator.clipboard.writeText(url).then(done, fail); } catch (e) { fail(); }
  };
  Net.onStatus(() => {
    const l = Net.label();
    $('homeNet').textContent = l + (Net.mode === 'locale' ? ' — demo tra schede dello stesso browser' : Net.live ? ' — pronto per due dispositivi' : '');
    $('hNet').textContent = l; $('mNet').textContent = l;
  });
  /* pop-up iniziale: spiega la stanza e invita a modificare il codice */
  setTimeout(() => {
    if (role) return;
    const code = $('codeInput').value, edit = () => { const i = $('codeInput'); i.focus(); i.select(); };
    if (qc) modal('Sei stato invitato', 'Entrerai nella stanza ' + qc + '.\n\nScegli il tuo ruolo: chi nasconde gli oggetti è il Goblin Master, chi li cerca è il Cacciatore.', [{ t: 'OK' }]);
    else if (kept) { /* ricarica della stessa scheda: si resta nella stessa stanza */ }
    else modal('La tua stanza: ' + code, 'Ogni volta che apri il gioco nasce una stanza nuova con un codice diverso.\n\nPer giocare in due serve lo STESSO codice sui due telefoni:\n\n• se sei il primo, tieni ' + code + ' e dillo al tuo amico;\n\n• se il tuo amico ha già un codice, scrivi il suo al posto di questo.', [{ t: 'TENGO ' + code }, { t: 'SCRIVO QUELLO DEL MIO AMICO', fn: edit }]);
  }, 350);

  /* ================= CACCIATORE ================= */
  let hSeq = -1, hFx = null, hStarted = false, lastSync = 0, tickT = null, tickAt = 0, jamUntil = 0, spinUntil = 0, invLeft = 0, firstState = true, helpLocal = 0, helpGid = '', helpWait = 0, atmoKey = '';
  const canvas = $('radar'), ctx = canvas.getContext('2d');

  function initHunter() {
    hSeq = -1; hFx = null; firstState = true; hStarted = false; helpLocal = 0; helpGid = '';
    $('ovCode').textContent = state.code;
    $('ovStart').hidden = false;
    for (const id of ['ovFound', 'ovCount', 'ovEnd']) $(id).hidden = true;
    $('dist').textContent = ''; invLeft = 0; pushExtra();
    $('bars').textContent = ''; for (let i = 0; i < 7; i++) { const b = document.createElement('i'); b.style.height = (30 + i * 11.5) + '%'; $('bars').appendChild(b); }
    renderHunter();
    Net.load().then(s => { if (s && role === 'hunter') onState(s); });
  }
  $('startBtn').onclick = () => { Snd.unlock(); hStarted = true; $('ovStart').hidden = true; Snd.msg(); renderHunter(); schedTick(); };
  $('hMute').onclick = () => { Snd.setMuted(!Snd.muted); $('hMute').textContent = Snd.muted ? '🔇' : '🔊'; };
  $('hHelp').onclick = () => {
    const s = state; if (!hunting(s) || helpLocal >= s.rules.hints || Date.now() < helpWait) return;
    helpLocal++; helpWait = Date.now() + 8000; sess.set('ggpr.help.' + s.gid, helpLocal); pushExtra(); Net.pingNow();
    toast('RICHIESTA INVIATA', 'next'); Snd.msg(); renderHunter();
  };
  function pushExtra() { Net._extra = { inv: invLeft, help: helpLocal, gid: state.gid }; }

  Net.onState(s => { if (role === 'hunter') onState(s); else if (role === 'master') onMasterEcho(s); });

  function onState(s) {
    if (typeof s.seq !== 'number' || !Array.isArray(s.items) || !s.rules) return;
    if (s.seq < hSeq) return;
    const same = s.seq === hSeq;
    if (same && Math.abs(s.t - state.t) < 3 && s.running === state.running) return; // battito senza novità
    const prev = state; state = s; hSeq = s.seq; lastSync = Date.now();
    if (s.gid !== helpGid) { helpGid = s.gid; helpLocal = sess.get('ggpr.help.' + s.gid, 0); }
    if (s.helpUsed > helpLocal) helpLocal = s.helpUsed;
    if (s.helpUsed >= helpLocal) helpWait = 0;
    pushExtra();
    if (!same) {
      if (!firstState && s.fx && s.fx.id !== hFx) playFx(s.fx);
      if (s.fx) hFx = s.fx.id;
      if (!firstState && hunting(s) && hunting(prev) && s.prox !== prev.prox && s.cur === prev.cur) {
        Snd.prox(s.prox); toast(s.prox > prev.prox ? '🔥 PIÙ CALDO!' : '❄ PIÙ FREDDO…', s.prox > prev.prox ? 'hot' : 'cold');
        if (s.prox === 3) { Snd.vibrate([80, 60, 80, 60, 200]); jamUntil = Date.now() + 900; say('CI SEI QUASI!!! Non respirare…'); }
      }
      if (!firstState && s.phase === 'play' && hunting(s) && (s.cur !== prev.cur || prev.phase !== 'play')) { toast(prev.phase !== 'play' ? 'CACCIA APERTA!' : 'NUOVO BERSAGLIO!', 'next'); Snd.flash(); }
    }
    firstState = false;
    renderHunter(); schedTick();
  }

  function buildAtmo(kind) {
    if (atmoKey === kind) return; atmoKey = kind; const a = $('atmo'); a.textContent = ''; a.className = 'atmo ' + kind;
    if (kind === 'none') return;
    for (let i = 0; i < 22; i++) { const f = document.createElement('i'); f.style.cssText = 'left:' + (Math.random() * 100) + '%;animation-duration:' + (6 + Math.random() * 8) + 's;animation-delay:-' + (Math.random() * 10) + 's;opacity:' + (0.2 + Math.random() * 0.5) + ';font-size:' + (8 + Math.random() * 10) + 'px'; if (kind === 'snow') f.textContent = '❄'; a.appendChild(f); }
  }
  function renderHunter() {
    const s = state, c = count(s), n = N(s), h = hunting(s), it = item(s, s.cur), P = PROX[s.prox] || PROX[0], th = theme(s);
    buildAtmo(th.atmo);
    $('hCountTxt').textContent = c + '/' + n;
    Icons.put($('hCountIco'), it.i);
    $('hScore').hidden = !s.rules.score; $('hScoreTxt').textContent = s.score;
    $('hTimerTxt').textContent = fmt(s.t);
    const base = clockBase(s), timed = s.rules.time !== 'none';
    $('hDangerRow').style.visibility = timed ? 'visible' : 'hidden';
    $('hDanger').style.width = Math.min(100, Math.max(4, (base ? 1 - s.t / base : 0) * 100)) + '%';
    $('hunter').classList.toggle('urgent', timed && s.phase === 'play' && s.t <= (s.rules.time === 'each' ? 20 : 60) && (s.rules.time === 'total' || h));
    const strip = $('hStrip');
    while (strip.children.length > n) strip.lastChild.remove();
    while (strip.children.length < n) { const d = document.createElement('span'); d.className = 'sic'; strip.appendChild(d); }
    strip.classList.toggle('many', n > 8);
    [...strip.children].forEach((d, i) => { Icons.put(d, item(s, i).i, s.st[i] === 1 ? 'done' : null); d.className = 'sic ' + (s.st[i] === 1 ? 'done' : s.st[i] === 2 ? 'miss' : (i === s.cur && s.phase === 'play' ? 'cur' : '')); });
    $('hSeek').textContent = s.phase === 'play' && h ? 'CERCA: ' + it.n : s.phase === 'lobby' ? s.title : '';
    $('proxLabel').textContent = s.phase === 'lobby' ? 'IN ATTESA…' : s.phase === 'play' ? (h ? P.t : 'ASPETTA IL PROSSIMO…') : 'FINE';
    $('proxLabel').style.color = h ? P.c : '#b9f';
    [...$('bars').children].forEach((b, i) => b.className = h && i < P.bars ? 'on b' + i : '');
    $('radarMsg').textContent = s.phase === 'lobby' ? 'Il Goblin sta preparando la trappola…' : (s.phase === 'play' && !h ? 'Il Goblin sceglie il prossimo bersaglio…' : '');
    $('hunter').dataset.prox = h ? s.prox : -1;
    const left = Math.max(0, s.rules.hints - helpLocal);
    $('hHelp').hidden = !(s.rules.hints > 0 && s.phase === 'play'); $('hHelp').disabled = !h || left === 0 || Date.now() < helpWait; $('hHelpN').textContent = left;
    setFace($('bubbleImg'), s); $('ovGob').src = 'assets/' + th.gob + '.webp';
    $('ovTitle').textContent = hSeq >= 0 ? s.title.toUpperCase() : 'RADAR SPENTO';
    const ended = s.phase === 'end' && $('ovFound').hidden;
    if (ended && $('ovEnd').hidden) showEnd(); else if (!ended) $('ovEnd').hidden = true;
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

  /* orologio locale tra un aggiornamento e l'altro + stato del collegamento */
  setInterval(() => {
    if (role !== 'hunter') return;
    const s = state;
    if (s.running && s.phase === 'play') {
      if (s.rules.time === 'none') s.t++; else if (s.t > 0 && (s.rules.time === 'total' || hunting(s))) s.t--;
      renderHunter();
    }
    const m = Net.masterOnline() || (hSeq >= 0 && Date.now() - lastSync < 9000);
    $('ovWait').textContent = m ? 'Goblin Master collegato ✓' : 'Nessun Goblin Master nella stanza ' + s.code + '. Controllate di avere lo stesso codice.';
    $('ovWait').classList.toggle('ok', m);
    $('hNet').classList.toggle('stale', Net.mode !== 'offline' && hSeq >= 0 && Date.now() - lastSync > 9000);
  }, 1000);

  /* animazione radar */
  function frame(t) {
    requestAnimationFrame(frame);
    if (role === 'hunter') {
      const S = Radar.fit(canvas), now = Date.now(), jam = now < jamUntil, h = hunting(state);
      Radar.draw(ctx, S, t * (now < spinUntil ? 9 : 1), { skin: state.skin, prox: h ? state.prox : -1, idle: !h, jam, tickAge: performance.now() - tickAt });
      Radar.target($('target'), { skin: state.skin, icon: item(state, state.cur).i, prox: h ? state.prox : -1, idle: !h, jam }, t);
      $('jam').style.opacity = jam ? 1 : 0;
    } else if (role === 'master' && !$('deck').hidden) {
      const c = $('mRadar'), S = Radar.fit(c), h = hunting(state);
      Radar.draw(c.getContext('2d'), S, t, { skin: state.skin, prox: h ? state.prox : 0, idle: false, jam: false });
      Radar.target($('mTarget'), { skin: state.skin, icon: item(state, state.cur).i, prox: h ? state.prox : 0, idle: false }, t);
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
    const w = $('radarWrap'), H = $('hunter'), s = state, D = DIFF(s), th = theme(s);
    switch (fx.t) {
      case 'found': {
        stopTick(); Snd.found(); Snd.vibrate([100, 50, 100, 50, 300]); flash('#ffb347', 2);
        const it = item(s, fx.i);
        Icons.put($('foundIco'), it.i, 'done'); $('foundName').textContent = it.n;
        $('foundTxt').textContent = count(s) + '/' + N(s);
        $('foundPts').textContent = s.rules.score && fx.p ? '+' + fx.p + ' punti' : '';
        const o = $('ovFound'); o.hidden = false; o.classList.remove('go'); void o.offsetWidth; o.classList.add('go');
        setTimeout(() => { o.hidden = true; renderHunter(); }, 3200);
        break;
      }
      case 'miss': Snd.boom(); Snd.vibrate([300, 100, 300]); flash('#ff7b00', 3); say('Tempo scaduto per "' + item(s, fx.i).n + '". Perso! 😈'); break;
      case 'helpack': Snd.msg(); say('Richiesta ricevuta… vediamo se il Goblin è generoso 😈'); break;
      case 'laugh': Snd.laugh(); Snd.vibrate([60, 40, 60, 40, 60]); { const l = layer('laughface', 1900); const im = document.createElement('img'); im.alt = ''; setFace(im, s); l.appendChild(im); } break;
      case 'jam': Snd.jam(); jamUntil = Date.now() + 3500 * D; Snd.vibrate(300); break;
      case 'flash': Snd.flash(); flash('#b6ff5c', 5); w.classList.remove('blink'); void w.offsetWidth; w.classList.add('blink'); break;
      case 'msg': Snd.msg(); Snd.vibrate(80); say(String(fx.text || '').slice(0, 120)); break;
      case 'count': {
        let n = Math.min(20, fx.n || 10); const o = $('ovCount'); o.hidden = false; clearInterval(cdT);
        const step = () => { $('cdNum').textContent = n; Snd.alarm(n <= 3); Snd.vibrate(60); o.classList.remove('beat'); void o.offsetWidth; o.classList.add('beat'); if (n-- <= 0) { clearInterval(cdT); o.hidden = true; flash('#ff4040', 3); Snd.laugh(); say('Ti è andata bene… per ora! 😈'); } };
        step(); cdT = setInterval(step, 1000); break;
      }
      case 'boom': Snd.boom(); Snd.vibrate([400, 100, 400]); flash('#ff7b00', 4); break;
      /* ---- distrazioni (durata e quantità dipendono dalla difficoltà) ---- */
      case 'invade': invade([4, 6, 9][s.rules.diff] || 6); break;
      case 'slime': { Snd.splat(); Snd.vibrate(60); let h = ''; const pick = [1, 2, 3, 4, 6, 7, 8, 9], k = [3, 5, 8][s.rules.diff] || 5;
        for (let i = 0; i < k; i++) h += '<img src="assets/slime' + pick[Math.floor(Math.random() * pick.length)] + '.webp" style="left:' + (5 + Math.random() * 55) + '%;top:' + (8 + Math.random() * 55) + '%;--r:' + (Math.random() * 360) + 'deg;animation-delay:' + (i * 0.22) + 's" alt="">';
        layer('slime', 2600 + k * 220, h); for (let i = 1; i < k; i++) setTimeout(Snd.splat, i * 220); break; }
      case 'slimewall': Snd.splat(); Snd.jam(); layer('slimewall', 4200, '<img src="assets/slime5.webp" alt=""><img src="assets/slime10.webp" alt=""><img src="assets/slime5.webp" alt="">'); break;
      case 'fog': { Snd.jam(); const l = layer('fog', 6500 * D, '<i></i><i></i><i></i><i></i><i></i><i></i>'); l.style.setProperty('--dur', 6.5 * D + 's'); break; }
      case 'spin': Snd.flash(); spinUntil = Date.now() + 5000 * D; w.classList.remove('spin'); void w.offsetWidth; w.style.setProperty('--dur', 5 * D + 's'); w.classList.add('spin'); setTimeout(() => w.classList.remove('spin'), 5000 * D); break;
      case 'blackout': { Snd.boom(); const l = layer('blackout', 4500 * D, '<b>BLACKOUT</b>'); l.style.setProperty('--dur', 4.5 * D + 's'); break; }
      case 'blizzard': { Snd.jam(); let h = ''; for (let i = 0; i < 60; i++) h += '<i style="left:' + (Math.random() * 100) + '%;animation-duration:' + (0.9 + Math.random() * 1.6) + 's;animation-delay:-' + Math.random() * 2 + 's;font-size:' + (14 + Math.random() * 34) + 'px">❄</i>'; layer('blizzard', 6500 * D, h); break; }
      case 'rain': { Snd.msg(); const keys = s.items.map(x => x.i).concat(th.icons), l = layer('rain', 6500 * D);
        for (let i = 0; i < Math.round(26 * D); i++) { const d = document.createElement('span'); Icons.put(d, keys[i % keys.length]); d.style.cssText = 'left:' + (Math.random() * 92) + '%;--sz:' + (40 + Math.random() * 60) + 'px;animation-duration:' + (1.6 + Math.random() * 2.2) + 's;animation-delay:' + Math.random() * 3 * D + 's'; l.appendChild(d); } break; }
      case 'flip': Snd.laugh(); H.classList.add('flip'); setTimeout(() => H.classList.remove('flip'), 5000 * D); break;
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
      const im = document.createElement('img'); im.alt = 'Goblin';
      if (i % 3 === 2) im.src = 'assets/' + theme(state).gob + '.webp'; else setFace(im, state);
      const sz = 26 + Math.random() * 18;
      im.style.cssText = 'left:' + (Math.random() * (100 - sz)) + '%;top:' + (12 + Math.random() * 58) + '%;width:' + sz + '%;animation-delay:' + (i * 0.08) + 's,-' + Math.random() * 2 + 's';
      im.onpointerdown = e => {
        e.preventDefault(); if (im.dataset.k) return; im.dataset.k = 1; im.classList.add('pop'); Snd.tick(3); Snd.vibrate(30);
        invLeft--; pushExtra(); Net.pingNow(); setTimeout(() => im.remove(), 350);
        if (invLeft <= 0) { box.remove(); toast('RADAR LIBERO!', 'next'); Snd.prox(3); }
      };
      box.appendChild(im); invLeft++;
    }
    pushExtra(); Net.pingNow();
  }
  function showEnd() {
    const s = state, c = count(s), n = N(s), th = theme(s);
    stopTick(); $('ovEnd').hidden = false; $('ovEnd').dataset.res = s.res;
    $('endTitle').textContent = s.res === 'won' ? 'MISSIONE COMPIUTA!' : s.res === 'partial' ? 'CACCIA FINITA!' : 'TEMPO SCADUTO!';
    const im = $('endImg'); im.hidden = !(s.res === 'won' && th.endImg); if (!im.hidden) im.src = 'assets/' + th.endImg + '.webp';
    $('endCount').textContent = c + '/' + n; $('endScoreBox').hidden = !s.rules.score; $('endScore').textContent = s.score; $('endTime').textContent = fmt(s.elapsed);
    const stars = c === 0 ? 0 : Math.max(1, Math.round(3 * c / n) - (s.res === 'won' ? 0 : c === n ? 0 : 0));
    $('endStars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
    $('endTxt').textContent = s.res === 'won' ? th.win : s.res === 'partial' ? 'Ne hai trovati ' + c + ' su ' + n + '. Il Goblin si tiene il resto!' : c ? 'Il tempo è finito con ' + c + ' su ' + n + '. Il Goblin ride ancora!' : 'Il Goblin ha vinto… questa volta!';
    if (s.res === 'won') { Snd.win(); Snd.vibrate([200, 100, 200, 100, 500]); } else Snd.laugh();
    if (!c) return;
    const cv = $('confetti'), x = cv.getContext('2d'); cv.width = innerWidth; cv.height = innerHeight;
    const P = Array.from({ length: 40 * stars }, () => ({ x: Math.random() * cv.width, y: -Math.random() * cv.height, v: 1 + Math.random() * 3, s: 4 + Math.random() * 7, c: ['#7cff2b', '#c77dff', '#ff9d2e', '#ff4b4b', '#fff', '#ffd23d'][Math.floor(Math.random() * 6)], r: Math.random() * 6 }));
    (function loop() { if ($('ovEnd').hidden) return; x.clearRect(0, 0, cv.width, cv.height); for (const p of P) { p.y += p.v; p.r += 0.1; p.x += Math.sin(p.r) * 1.2; if (p.y > cv.height) p.y = -10; x.fillStyle = p.c; x.fillRect(p.x, p.y, p.s, p.s * (0.4 + Math.abs(Math.sin(p.r)) * 0.6)); } requestAnimationFrame(loop); })();
  }

  /* ================= GOBLIN MASTER ================= */
  let mReady = false, hbT = null, hbN = 0, softT = null, setupOpen = false, itemsKey = '', lastCfg = '', alertT = null;
  function initMaster() {
    mReady = false; setupOpen = false; itemsKey = ''; lastCfg = '';
    $('mCode').textContent = state.code;
    const local = store.get('ggpr.state2.' + state.code, null);
    if (local && local.v === 2 && local.code === state.code) state = local;
    chips($('mQuick'), QUICK.map(q => [q, q]), () => false, q => fx('msg', { text: q }));
    renderMaster();
    Net.load().then(s => { if (role === 'master' && s && s.seq > state.seq) state = s; mReady = true; renderMaster(); push(false, true); });
    clearInterval(hbT);
    hbT = setInterval(() => {
      if (role !== 'master') return;
      const s = state;
      if (s.running && s.phase === 'play') {
        s.elapsed++; const h = hunting(s); if (h) s.el[s.cur]++;
        if (s.rules.time === 'none') s.t = s.elapsed;
        else if (s.rules.time === 'total') { s.t = Math.max(0, s.t - 1); if (s.t === 0) { act(x => { x.phase = 'end'; x.res = 'lost'; x.running = false; x.fx = { t: 'boom' }; }); return; } }
        else if (h) { s.t = Math.max(0, s.t - 1); if (s.t === 0) { act(x => { const i = x.cur; x.st[i] = 2; x.fx = { t: 'miss', i }; checkEnd(x); }); return; } }
      }
      hbN++; if (hbN % 2 === 0) push(false, hbN % 10 === 0);   // battito: riallinea chi ha perso un messaggio
      renderMaster(true);
    }, 1000);
    if (!store.get('ggpr.tour2', 0)) { store.set('ggpr.tour2', 1); setTimeout(() => { if (role === 'master' && state.phase === 'lobby') modal('Benvenuto, Goblin Master', '1. Nascondi gli oggetti in casa.\n\n2. Qui sotto scegli tema, oggetti e regole: i pulsanti "?" spiegano ogni scelta.\n\n3. Premi INIZIA LA CACCIA: comparirà la plancia con indizi, disturbi e messaggi.\n\nIl cacciatore deve entrare nella stanza ' + state.code + '.'); }, 400); }
  }
  /* richieste di aiuto e stato del cacciatore arrivano dalla sua "presenza" */
  setInterval(() => {
    if (role !== 'master') return;
    const s = state, x = Net._hunterExtra;
    if (x && x.gid === s.gid && s.phase === 'play' && x.help > s.helpUsed && s.helpUsed < s.rules.hints) {
      act(z => { z.helpUsed = Math.min(z.rules.hints, x.help); if (z.rules.score) z.score = Math.max(0, z.score - 20); z.fx = { t: 'helpack' }; });
      const a = $('mAlert'); a.textContent = '🙋 Il cacciatore chiede aiuto! Mandagli un indizio. (aiuti rimasti: ' + (s.rules.hints - s.helpUsed) + ')'; a.hidden = false;
      Snd.alarm(true); Snd.vibrate([100, 60, 100]); tab('msg'); clearTimeout(alertT); alertT = setTimeout(() => { a.hidden = true; }, 15000);
    }
  }, 400);

  function saveCfg() { const s = state; store.set('ggpr.cfg2', { theme: s.theme, title: s.title, items: s.items, rules: s.rules, skin: s.skin }); }
  function push(bump, persist) {
    if (bump) state.seq++;
    store.set('ggpr.state2.' + state.code, state);
    Net.publish(state, persist);
  }
  /* ogni comando del Master passa da qui: modifica lo stato e lo pubblica subito */
  function act(fn) {
    Snd.unlock(); state.fx = null; fn(state);
    if (state.fx && !state.fx.id) state.fx.id = state.seq + 1;
    saveCfg(); push(true, true); renderMaster();
  }
  /* modifiche mentre si scrive (nomi): pubblica dopo una breve pausa, senza ridisegnare i campi */
  function soft(fn) { fn(state); state.fx = null; saveCfg(); clearTimeout(softT); softT = setTimeout(() => { push(true, true); renderMaster(); }, 500); }
  function fx(t, extra) { act(s => { s.fx = Object.assign({ t }, extra || {}); }); }
  function onMasterEcho(s) { if (mReady && s.seq > state.seq && s.v === 2) { state = s; renderMaster(); } }
  function checkEnd(s) { if (s.st.every(v => v !== 0)) { const c = count(s); s.phase = 'end'; s.running = false; s.res = c === N(s) ? 'won' : c ? 'partial' : 'lost'; } }
  function setCur(s, i) { s.cur = i; s.prox = 0; if (s.rules.time === 'each') s.t = Math.max(1, s.rules.each + s.ex[i] - s.el[i]); }
  function nextFree(s) { const n = N(s); for (let k = 1; k <= n; k++) { const i = (s.cur + k) % n; if (s.st[i] === 0) return i; } return -1; }
  function reclock(s) { s.t = s.rules.time === 'total' ? Math.max(10, s.rules.total - s.elapsed) : s.rules.time === 'each' ? Math.max(1, s.rules.each + (s.ex[s.cur] || 0) - (s.el[s.cur] || 0)) : s.elapsed; }

  function chips(box, items, cur, on) {
    box.textContent = '';
    for (const [k, label] of items) { const b = document.createElement('button'); b.className = 'chip' + (cur(k) ? ' on' : ''); b.textContent = label; b.onclick = () => on(k); box.appendChild(b); }
  }
  function tab(name) {
    document.querySelectorAll('#mTabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
    document.querySelectorAll('#deck [data-pane]').forEach(p => { p.hidden = p.dataset.pane !== name; });
  }
  document.querySelectorAll('#mTabs [data-tab]').forEach(b => b.onclick = () => tab(b.dataset.tab));

  /* ---------- preparazione ---------- */
  function pickIcon(i) {
    const g = document.createElement('div'); g.className = 'icongrid';
    for (const k of Icons.all()) { const b = document.createElement('button'); Icons.put(b, k); if (k === item(state, i).i) b.classList.add('on'); b.onclick = () => { $('modal').hidden = true; act(s => { s.items[i].i = k; }); }; g.appendChild(b); }
    modal('Icona per "' + (item(state, i).n || 'oggetto ' + (i + 1)) + '"', g, [{ t: 'ANNULLA' }]);
  }
  function resize(s, n) {
    n = Math.max(1, Math.min(MAXN, n)); const th = theme(s);
    while (s.items.length < n) { const i = s.items.length; s.items.push({ n: th.word + ' ' + (i + 1), i: th.icons[i % th.icons.length] }); for (const k of ['st', 'el', 'ex', 'pts']) s[k].push(0); }
    while (s.items.length > n) { const i = s.items.length - 1; if (s.phase !== 'lobby' && (s.st[i] !== 0 || i === s.cur)) break; s.items.pop(); for (const k of ['st', 'el', 'ex', 'pts']) s[k].pop(); }
    if (s.cur >= s.items.length) s.cur = 0;
    if (s.phase === 'end' && s.st.some(v => v === 0)) { s.phase = 'play'; s.running = true; s.res = ''; }
  }
  function applyTheme(s, k) {
    const old = theme(s), th = THEMES[k], re = new RegExp('^(' + Object.values(THEMES).map(t => t.word).join('|') + ') \\d+$');
    if (!s.title || s.title === old.title) s.title = th.title;
    s.items.forEach((it, i) => { if (!it.n || re.test(it.n)) it.n = th.word + ' ' + (i + 1); if (s.phase === 'lobby' || s.st[i] === 0) it.i = th.icons[i % th.icons.length]; });
    s.theme = k; s.skin = Object.assign({}, s.skin, { color: th.color });
  }
  function renderSetup() {
    const s = state, r = s.rules, live = s.phase !== 'lobby';
    chips($('suTheme'), Object.entries(THEMES).map(([k, t]) => [k, t.name]), k => s.theme === k, k => act(z => applyTheme(z, k)));
    const ti = $('suTitle'); if (document.activeElement !== ti) ti.value = s.title;
    $('suN').textContent = N(s);
    const key = s.theme + '|' + s.items.map(x => x.i).join(',') + '|' + s.st.join('');
    if (key !== itemsKey) {
      itemsKey = key; const box = $('suItems'); box.textContent = '';
      s.items.forEach((it, i) => {
        const row = document.createElement('div'); row.className = 'su-item' + (s.st[i] ? ' locked' : '');
        const ib = document.createElement('button'); ib.className = 'su-ico'; ib.setAttribute('aria-label', 'Cambia icona'); Icons.put(ib, it.i); ib.onclick = () => pickIcon(i);
        const nb = document.createElement('b'); nb.textContent = i + 1;
        const inp = document.createElement('input'); inp.maxLength = 24; inp.value = it.n; inp.placeholder = 'Nome oggetto ' + (i + 1); inp.setAttribute('aria-label', 'Nome oggetto ' + (i + 1));
        inp.oninput = () => soft(z => { z.items[i].n = inp.value.slice(0, 24); });
        row.append(ib, nb, inp); box.appendChild(row);
      });
    }
    chips($('suTimeMode'), [['total', 'Totale'], ['each', 'Per oggetto'], ['none', 'Senza tempo']], k => r.time === k, k => act(z => { z.rules.time = k; reclock(z); }));
    const tv = $('suTimeVal'); tv.hidden = r.time === 'none';
    if (r.time === 'total') chips(tv, [[300, '5′'], [600, '10′'], [900, '15′'], [1200, '20′'], [1800, '30′']], v => r.total === +v, v => act(z => { z.rules.total = +v; reclock(z); }));
    else if (r.time === 'each') chips(tv, [[60, '1′'], [120, '2′'], [180, '3′'], [300, '5′']], v => r.each === +v, v => act(z => { z.rules.each = +v; reclock(z); }));
    chips($('suDiff'), [[0, 'Facile'], [1, 'Normale'], [2, 'Cattivo']], v => r.diff === +v, v => act(z => { z.rules.diff = +v; }));
    chips($('suHints'), [[0, 'Nessuno'], [1, '1'], [3, '3'], [5, '5']], v => r.hints === +v, v => act(z => { z.rules.hints = +v; }));
    chips($('suScore'), [[1, 'Attivo'], [0, 'Spento']], v => r.score === +v, v => act(z => { z.rules.score = +v; }));
    $('mStart').hidden = live;
    $('setupLead').textContent = live ? 'Le modifiche arrivano subito sul telefono del cacciatore.' : 'Prepara la caccia in 3 passi. Potrai cambiare tutto anche durante la partita con ⚙.';
    $('suFoot').textContent = live ? '' : 'Il cacciatore entra con il codice ' + s.code + (Net.hunterOnline() ? ' — è già in stanza ✓' : ' — non è ancora in stanza');
  }
  $('suTitle').oninput = () => soft(z => { z.title = $('suTitle').value.slice(0, 30) || theme(z).title; });
  $('suLess').onclick = () => act(z => resize(z, N(z) - 1));
  $('suMore').onclick = () => act(z => resize(z, N(z) + 1));
  $('mGear').onclick = () => { setupOpen = true; itemsKey = ''; renderMaster(); };
  $('setupClose').onclick = () => { setupOpen = false; renderMaster(); };

  function renderCfg() {
    const k = state.skin, set = (key, v) => act(s => { s.skin = Object.assign({}, s.skin, { [key]: v }); });
    chips($('cfgStyle'), Object.entries(Radar.STYLES), x => k.style === x, v => set('style', v));
    chips($('cfgColor'), Object.entries(Radar.COLORS).map(([a, b]) => [a, b.name]), x => k.color === x, v => set('color', v));
    chips($('cfgExtra'), [['grid', 'Griglia'], ['blips', 'Echi'], ['trail', 'Scia']], x => k[x] !== 0, v => set(v, k[v] === 0 ? 1 : 0));
  }
  function renderMaster(light) {
    const s = state, c = count(s), n = N(s), h = hunting(s), it = item(s, s.cur), live = s.phase !== 'lobby';
    $('mTimerTxt').textContent = fmt(s.t);
    const on = Net.hunterOnline();
    $('mHunter').textContent = on ? 'Cacciatore ✓' : 'Cacciatore assente';
    $('mHunter').classList.toggle('on', on);
    const x = Net._hunterExtra, inv = x && x.inv;
    $('mInv').textContent = on && inv > 0 ? '👹 Goblin ancora sul suo schermo: ' + inv : '';
    $('mPhase').textContent = s.phase === 'play' ? (h ? 'CERCA: ' + it.n : 'SCEGLI IL PROSSIMO OGGETTO') : s.phase === 'end' ? (s.res === 'won' ? 'VITTORIA ' : s.res === 'partial' ? 'FINITA ' : 'TEMPO SCADUTO ') + c + '/' + n : '';
    $('mPhase').dataset.p = s.phase === 'end' ? s.res : s.phase;
    $('mScore').hidden = !s.rules.score; $('mScore').textContent = '★ ' + s.score + '  ·  ' + c + '/' + n;
    $('mPause').textContent = s.running ? '⏸' : '▶';
    $('mProxTxt').textContent = h ? PROX[s.prox].t : '—';
    if (!live || setupOpen) $('suFoot').textContent = live ? '' : 'Il cacciatore entra con il codice ' + s.code + (on ? ' — è già in stanza ✓' : ' — non è ancora in stanza');
    if (light) return;
    $('mTitle').textContent = (s.title || 'Centrale Goblin').toUpperCase();
    const showSetup = !live || setupOpen;
    $('setup').hidden = !showSetup; $('setup').classList.toggle('sheet', live); $('deck').hidden = !live; $('mGear').hidden = !live;
    document.body.classList.toggle('noscroll', live && setupOpen);
    if (showSetup) renderSetup();
    if (!live) return;
    const box = $('mItems'); box.textContent = '';
    s.items.forEach((x, i) => {
      const b = document.createElement('button'); b.className = 'ichip ' + (s.st[i] === 1 ? 'found' : s.st[i] === 2 ? 'miss' : i === s.cur ? 'cur' : '');
      const ic = document.createElement('span'); Icons.put(ic, x.i, s.st[i] === 1 ? 'done' : null);
      const nm = document.createElement('em'); nm.textContent = x.n || 'Oggetto ' + (i + 1);
      b.append(ic, nm); b.disabled = s.st[i] !== 0 || s.phase !== 'play';
      b.onclick = () => { if (s.phase === 'play' && s.st[i] === 0 && i !== s.cur) act(z => setCur(z, i)); };
      box.appendChild(b);
    });
    const play = s.phase === 'play', nf = nextFree(s);
    document.querySelectorAll('#mProx [data-prox]').forEach(b => { b.classList.toggle('sel', h && +b.dataset.prox === s.prox); b.disabled = !h; });
    $('mFound').disabled = !h;
    $('mNext').disabled = !(play && nf >= 0 && nf !== s.cur);
    $('mNext').classList.toggle('pulse', play && !h && nf >= 0);
    $('mPause').disabled = !play; $('mPlus').disabled = $('mMinus').disabled = !play || s.rules.time === 'none';
    $('master').dataset.phase = s.phase;
    const key = JSON.stringify(s.skin); if (key !== lastCfg) { lastCfg = key; renderCfg(); }
    $('mFoot').textContent = Net.live ? 'Collegamento live attivo · stanza ' + s.code : Net.mode === 'locale' ? 'Modalità demo: funziona solo tra schede dello stesso browser.' : 'Nessun collegamento disponibile.';
  }

  function start() {
    act(s => {
      const n = N(s), z = () => Array(n).fill(0), th = theme(s);
      s.items.forEach((it, i) => { if (!it.n.trim()) it.n = th.word + ' ' + (i + 1); });
      s.phase = 'play'; s.res = ''; s.running = true; s.gid = rid(6); s.st = z(); s.el = z(); s.ex = z(); s.pts = z(); s.cur = 0; s.prox = 0; s.elapsed = 0; s.score = 0; s.helpUsed = 0; reclock(s);
    });
    tab('dis'); window.scrollTo(0, 0);
  }
  $('mStart').onclick = () => {
    if (Net.hunterOnline()) return start();
    modal('Il cacciatore non c\'è ancora', 'Nessun cacciatore è entrato nella stanza ' + state.code + '.\n\nDeve aprire il gioco, scrivere questo codice e scegliere CACCIATORE. Se parti adesso il tempo scorre comunque.', [{ t: 'ASPETTO' }, { t: 'PARTO LO STESSO', fn: start }]);
  };
  $('mPause').onclick = () => act(s => { if (s.phase === 'play') s.running = !s.running; });
  const addTime = d => act(s => { if (s.phase !== 'play' || s.rules.time === 'none') return; if (s.rules.time === 'each') { const v = Math.max(10, s.t + d) - s.t; s.ex[s.cur] += v; s.t += v; } else { s.t = Math.max(10, s.t + d); if (s.t > s.rules.total) s.rules.total = s.t; } });
  $('mPlus').onclick = () => addTime(60); $('mMinus').onclick = () => addTime(-60);
  document.querySelectorAll('#mProx [data-prox]').forEach(b => b.onclick = () => { if (hunting(state)) act(s => { s.prox = +b.dataset.prox; }); });
  $('mFound').onclick = () => {
    if (!hunting(state)) return;
    act(s => { const i = s.cur, p = s.rules.score ? 100 + Math.max(0, 120 - s.el[i]) : 0; s.st[i] = 1; s.pts[i] = p; s.score += p; s.fx = { t: 'found', i, p }; checkEnd(s); });
  };
  $('mNext').onclick = () => { const i = nextFree(state); if (state.phase === 'play' && i >= 0 && i !== state.cur) act(s => setCur(s, i)); };
  const sendMsg = () => { const v = $('mMsg').value.trim(); if (!v) { $('mMsg').focus(); return; } fx('msg', { text: v.slice(0, 120) }); $('mMsg').value = ''; $('mAlert').hidden = true; };
  $('mSend').onclick = sendMsg; $('mMsg').onkeydown = e => { if (e.key === 'Enter') sendMsg(); };
  document.querySelectorAll('#deck [data-fx]').forEach(b => b.onclick = () => {
    fx(b.dataset.fx, b.dataset.fx === 'count' ? { n: 10 } : null);
    b.classList.remove('sent'); void b.offsetWidth; b.classList.add('sent');
  });
  $('mDice').onclick = () => { const r = o => { const k = Object.keys(o); return k[Math.floor(Math.random() * k.length)]; }; act(s => { s.skin = { style: r(Radar.STYLES), color: r(Radar.COLORS), grid: Math.random() < 0.7 ? 1 : 0, blips: Math.random() < 0.7 ? 1 : 0, trail: 1 }; }); };
  $('mReset').onclick = () => modal('Nuova partita?', 'La partita in corso viene chiusa e torni alla preparazione. Tema, oggetti e regole restano quelli che hai impostato.', [{ t: 'ANNULLA' }, { t: 'NUOVA PARTITA', cls: 'warn', fn: () => {
    const seq = state.seq; saveCfg(); state = fresh(state.code); state.seq = seq; setupOpen = false; itemsKey = ''; push(true, true); renderMaster(); window.scrollTo(0, 0);
  } }]);

  Net._status();
  window.__gg = { get state() { return state; }, get role() { return role; } };
})();
