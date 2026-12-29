/* Disegno del radar su canvas. Usato sia dal Cacciatore sia dall'anteprima del Master.
   skin = { style, color, target, grid, blips, trail }  –  prox 0..3, -1 = in attesa */
(function () {
  const COLORS = {
    acid:   { name: 'Verde acido', rgb: [124, 255, 43] },
    ice:    { name: 'Ghiaccio',    rgb: [92, 225, 255] },
    gold:   { name: 'Oro',         rgb: [255, 200, 61] },
    red:    { name: 'Rosso',       rgb: [255, 75, 75] },
    violet: { name: 'Viola',       rgb: [199, 125, 255] }
  };
  const STYLES = { sweep: 'Fascio', rings: 'Sonar', arcs: 'Onde', cross: 'Mirino', pulse: 'Battito' };
  const SPEED = [0.55, 1, 1.9, 3.2];

  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  /* blip pseudo-casuali ma stabili */
  const BL = Array.from({ length: 9 }, (_, i) => ({ a: (i * 2.399) % (Math.PI * 2), r: 0.25 + ((i * 0.618) % 1) * 0.65 }));

  function draw(ctx, S, t, o) {
    // o: {skin, prox, jam, tickAge, idle}
    const skin = o.skin || {}, col = (COLORS[skin.color] || COLORS.acid).rgb;
    const prox = o.prox < 0 ? 0 : o.prox, sp = o.idle ? 0.35 : SPEED[prox];
    const bright = o.idle ? 0.45 : 0.55 + prox * 0.15;
    const cx = S / 2, cy = S / 2, R = S / 2 - 2;
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip();
    // fondo
    const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    bg.addColorStop(0, rgba(col, 0.20 + prox * 0.05)); bg.addColorStop(0.7, rgba(col.map(v => v * 0.25), 0.55)); bg.addColorStop(1, '#030806');
    ctx.fillStyle = '#020503'; ctx.fillRect(0, 0, S, S); ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);
    const jit = o.jam ? (Math.random() - 0.5) * S * 0.03 : 0;
    ctx.translate(jit, 0);
    // griglia
    if (skin.grid !== 0) {
      ctx.strokeStyle = rgba(col, 0.13); ctx.lineWidth = 1;
      const g = S / 14;
      ctx.beginPath();
      for (let x = cx % g; x < S; x += g) { ctx.moveTo(x, 0); ctx.lineTo(x, S); }
      for (let y = cy % g; y < S; y += g) { ctx.moveTo(0, y); ctx.lineTo(S, y); }
      ctx.stroke();
    }
    // anelli + assi
    ctx.strokeStyle = rgba(col, 0.45 * bright + 0.1); ctx.lineWidth = Math.max(1, S / 260);
    for (let i = 1; i <= 4; i++) { ctx.beginPath(); ctx.arc(cx, cy, R * i / 4, 0, 7); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
    ctx.strokeStyle = rgba(col, 0.15);
    ctx.beginPath(); for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); } ctx.stroke();

    const ang = (t / 1000) * sp * 1.6;
    const style = STYLES[skin.style] ? skin.style : 'sweep';
    ctx.lineCap = 'round';
    if (style === 'sweep') {
      const trail = skin.trail === 0 ? 0.35 : 1.25;
      if (ctx.createConicGradient) {
        const cg = ctx.createConicGradient(ang - trail, cx, cy);
        const f = trail / (Math.PI * 2);
        cg.addColorStop(0, rgba(col, 0)); cg.addColorStop(f, rgba(col, 0.6 * bright)); cg.addColorStop(Math.min(1, f + 0.001), rgba(col, 0)); cg.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = cg; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, ang - trail, ang); ctx.fill();
      }
      ctx.strokeStyle = rgba([255, 255, 255], 0.85); ctx.lineWidth = S / 130; ctx.shadowColor = rgba(col, 1); ctx.shadowBlur = S / 20;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R); ctx.stroke(); ctx.shadowBlur = 0;
    } else if (style === 'rings') {
      const n = 3 + prox;
      for (let i = 0; i < n; i++) {
        const p = ((t / 1000) * sp * 0.45 + i / n) % 1;
        ctx.strokeStyle = rgba(col, (1 - p) * 0.9 * bright); ctx.lineWidth = S / 90 * (1 - p * 0.6);
        ctx.shadowColor = rgba(col, 1); ctx.shadowBlur = S / 30;
        ctx.beginPath(); ctx.arc(cx, cy, R * p, 0, 7); ctx.stroke();
      }
      ctx.shadowBlur = 0;
    } else if (style === 'arcs') {
      const lobes = 3;
      for (let l = 0; l < lobes; l++) {
        const base = ang * 0.6 + l * Math.PI * 2 / lobes;
        for (let i = 1; i <= 7; i++) {
          const p = ((t / 1000) * sp * 0.6 + i / 7) % 1, rr = R * (0.12 + p * 0.85);
          ctx.strokeStyle = rgba(col, (1 - p) * bright); ctx.lineWidth = S / 80;
          ctx.shadowColor = rgba(col, 1); ctx.shadowBlur = S / 40;
          ctx.beginPath(); ctx.arc(cx, cy, rr, base - 0.5, base + 0.5); ctx.stroke();
        }
      }
      ctx.shadowBlur = 0;
    } else if (style === 'cross') {
      ctx.strokeStyle = rgba(col, 0.9 * bright); ctx.lineWidth = S / 110; ctx.shadowColor = rgba(col, 1); ctx.shadowBlur = S / 30;
      const rr = R * (0.55 - prox * 0.09 + Math.sin(t / 300 * sp) * 0.04);
      for (let k = 0; k < 4; k++) { const a = ang * 0.7 + k * Math.PI / 2; ctx.beginPath(); ctx.arc(cx, cy, rr, a - 0.45, a + 0.45); ctx.stroke(); }
      for (let k = 0; k < 4; k++) { const a = -ang * 0.4 + k * Math.PI / 2 + 0.78; ctx.beginPath(); ctx.arc(cx, cy, rr * 1.35, a - 0.2, a + 0.2); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(cx - R * 0.95, cy); ctx.lineTo(cx - rr * 0.5, cy); ctx.moveTo(cx + rr * 0.5, cy); ctx.lineTo(cx + R * 0.95, cy);
      ctx.moveTo(cx, cy - R * 0.95); ctx.lineTo(cx, cy - rr * 0.5); ctx.moveTo(cx, cy + rr * 0.5); ctx.lineTo(cx, cy + R * 0.95); ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (style === 'pulse') {
      const p = ((t / 1000) * sp * 0.9) % 1, beat = Math.pow(1 - p, 3);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * (0.3 + beat * 0.7));
      g.addColorStop(0, rgba(col, 0.55 * bright * beat + 0.1)); g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = rgba(col, bright); ctx.lineWidth = S / 100; ctx.shadowColor = rgba(col, 1); ctx.shadowBlur = S / 30;
      ctx.beginPath();
      for (let x = 0; x <= S; x += 3) {
        const u = (x / S + t / 1600 * sp) % 1, spike = Math.exp(-Math.pow((u - 0.5) * 22, 2));
        const y = cy + R * 0.62 - Math.sin(u * 60) * spike * R * 0.3 - Math.sin(x / 9 + t / 200) * 2;
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke(); ctx.shadowBlur = 0;
    }

    // blip
    if (skin.blips !== 0) {
      const n = o.idle ? 2 : 3 + prox * 2;
      for (let i = 0; i < n; i++) {
        const b = BL[i], d = ((ang - b.a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        const al = style === 'sweep' ? Math.max(0, 1 - d / 3.5) : 0.35 + 0.35 * Math.sin(t / 400 + i);
        const x = cx + Math.cos(b.a) * b.r * R, y = cy + Math.sin(b.a) * b.r * R;
        ctx.fillStyle = rgba(col, al); ctx.shadowColor = rgba(col, 1); ctx.shadowBlur = S / 25;
        ctx.beginPath(); ctx.arc(x, y, S / 110 + al * S / 160, 0, 7); ctx.fill();
      }
      ctx.shadowBlur = 0;
    }

    // onda del ticchettio
    if (o.tickAge != null && o.tickAge < 500) {
      const p = o.tickAge / 500;
      ctx.strokeStyle = rgba([255, 255, 255], (1 - p) * 0.5); ctx.lineWidth = S / 70 * (1 - p);
      ctx.beginPath(); ctx.arc(cx, cy, R * (0.08 + p * 0.5), 0, 7); ctx.stroke();
    }
    // centro
    ctx.fillStyle = rgba(col, 0.9); ctx.shadowColor = rgba(col, 1); ctx.shadowBlur = S / 15;
    ctx.beginPath(); ctx.arc(cx, cy, S / 80, 0, 7); ctx.fill(); ctx.shadowBlur = 0;

    // interferenze
    if (o.jam) {
      for (let i = 0; i < 14; i++) {
        const y = Math.random() * S, h = 1 + Math.random() * S * 0.03;
        ctx.fillStyle = Math.random() < 0.5 ? rgba(col, 0.25 + Math.random() * 0.4) : 'rgba(199,125,255,' + (0.2 + Math.random() * 0.4) + ')';
        ctx.fillRect(Math.random() * S * 0.5 - S * 0.1, y, S * (0.3 + Math.random() * 0.8), h);
      }
      ctx.fillStyle = 'rgba(0,0,0,' + Math.random() * 0.25 + ')'; ctx.fillRect(0, 0, S, S);
    }
    // vignetta
    const vg = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(-S, -S, S * 3, S * 3);
    ctx.restore();
  }

  /* Icone degli oggetti: 'a:nome' = immagine in assets/, 'e:🔑' = emoji (qualsiasi tema) */
  const ASSET_ICONS = ['pumpkin', 'gift_purple', 'gift_red', 'orn1', 'orn2', 'orn3', 'orn4', 'star', 'hat', 'candy', 'stocking', 'tree'];
  const EMOJI_ICONS = ['🎁', '🔑', '💎', '🧸', '📦', '🍬', '🍫', '🥚', '⚽', '📖', '👟', '🧦', '🪙', '🧩', '🚗', '🦆', '🐰', '💌', '🎈', '👑', '🦴', '🧪', '🕶', '🔦'];
  const Icons = {
    assets: ASSET_ICONS, emoji: EMOJI_ICONS,
    all() { return ASSET_ICONS.map(a => 'a:' + a).concat(EMOJI_ICONS.map(e => 'e:' + e)); },
    /* mette l'icona dentro el senza mai interpretare testo altrui come HTML */
    put(el, key, variant) {
      key = String(key || 'a:pumpkin'); const tag = key + '|' + (variant || '');
      if (el.dataset.icon === tag) return; el.dataset.icon = tag; el.textContent = '';
      const name = key.slice(2);
      if (key[0] === 'a' && ASSET_ICONS.includes(name)) {
        const im = document.createElement('img'); im.alt = '';
        im.src = 'assets/' + (name === 'pumpkin' && variant ? 'pumpkin_' + variant : name) + '.webp'; el.appendChild(im);
      } else { const sp = document.createElement('span'); sp.className = 'emo'; sp.textContent = Array.from(name).slice(0, 4).join('') || '🎁'; el.appendChild(sp); }
    }
  };

  /* posizione/aspetto del bersaglio in base alla vicinanza */
  function target(el, o, t) {
    const skin = o.skin || {}, prox = o.prox;
    if (o.idle || prox < 0) { el.style.opacity = 0; return; }
    Icons.put(el, o.icon, [null, 'glow', 'glow', 'target'][prox]);
    const op = [0.10, 0.38, 0.75, 1][prox], sc = [0.42, 0.62, 0.85, 1.08][prox], dist = [34, 22, 10, 0][prox];
    const a = t / 2600 + 1.2, throb = 1 + Math.sin(t / (520 - prox * 130)) * (0.03 + prox * 0.025);
    const jx = o.jam ? (Math.random() - 0.5) * 6 : 0;
    el.style.opacity = o.jam ? op * (0.4 + Math.random() * 0.6) : op;
    el.style.transform = 'translate(-50%,-50%) translate(' + (Math.cos(a) * dist + jx) + '%,' + (Math.sin(a) * dist) + '%) scale(' + (sc * throb) + ')';
    el.style.filter = prox >= 2 ? 'drop-shadow(0 0 ' + (8 + prox * 6) + 'px ' + rgba((COLORS[skin.color] || COLORS.acid).rgb, 0.9) + ')' : 'saturate(' + (0.5 + prox * 0.3) + ')';
  }

  function fit(canvas) {
    const r = canvas.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1), s = Math.round(r.width * d);
    if (s && canvas.width !== s) { canvas.width = s; canvas.height = s; }
    return canvas.width;
  }

  window.Radar = { draw, target, fit, COLORS, STYLES };
  window.Icons = Icons;
})();
