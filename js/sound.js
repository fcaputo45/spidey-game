/* Suoni sintetizzati con WebAudio: nessun file audio. L'audio parte solo dopo un tocco. */
(function () {
  let ac = null, master = null, muted = false;
  const Snd = {
    unlock() {
      try {
        if (!ac) { ac = new (window.AudioContext || window.webkitAudioContext)(); master = ac.createGain(); master.gain.value = muted ? 0 : 0.9; master.connect(ac.destination); }
        if (ac.state === 'suspended') ac.resume();
      } catch (e) {}
    },
    get muted() { return muted; },
    setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.9; },
    vibrate(p) { try { if (!muted && navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
  };
  function tone(f, t0, d, type, vol, f2) {
    if (!ac) return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + (t0 || 0);
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + d + 0.05);
  }
  function noise(t0, d, vol, lp) {
    if (!ac) return;
    const n = Math.floor(ac.sampleRate * d), buf = ac.createBuffer(1, n, ac.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter(), t = ac.currentTime + (t0 || 0);
    s.buffer = buf; f.type = 'lowpass'; f.frequency.setValueAtTime(lp || 4000, t);
    if (lp && lp < 2000) f.frequency.exponentialRampToValueAtTime(80, t + d);
    g.gain.setValueAtTime(vol || 0.3, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }
  Snd.tick = prox => { tone([620, 780, 980, 1250][prox] || 620, 0, 0.07, 'square', 0.16); tone(([620, 780, 980, 1250][prox] || 620) * 2, 0, 0.04, 'sine', 0.1); };
  Snd.prox = prox => { for (let i = 0; i <= prox; i++) tone(440 * Math.pow(1.26, i), i * 0.09, 0.12, 'triangle', 0.25); };
  Snd.laugh = () => {
    const n = [520, 610, 560, 480, 430, 380, 330, 290];
    n.forEach((f, i) => { tone(f, i * 0.14, 0.11, 'sawtooth', 0.28, f * 0.8); tone(f * 1.5, i * 0.14, 0.09, 'square', 0.07, f * 1.2); });
    tone(240, n.length * 0.14, 0.5, 'sawtooth', 0.25, 110);
  };
  Snd.jam = () => { noise(0, 1.6, 0.22, 6000); tone(90, 0, 1.4, 'sawtooth', 0.12, 60); };
  Snd.flash = () => { tone(1400, 0, 0.25, 'sine', 0.25, 2400); tone(1400, 0.28, 0.25, 'sine', 0.25, 2400); };
  Snd.msg = () => { tone(880, 0, 0.1, 'triangle', 0.3); tone(1175, 0.1, 0.16, 'triangle', 0.3); };
  Snd.alarm = hi => { tone(hi ? 1040 : 740, 0, 0.18, 'square', 0.25); tone(hi ? 780 : 555, 0.2, 0.18, 'square', 0.25); };
  Snd.boom = () => { noise(0, 1.3, 0.8, 900); tone(140, 0, 0.9, 'sine', 0.6, 35); };
  Snd.found = () => {
    noise(0, 0.5, 0.5, 1200); tone(160, 0, 0.4, 'sine', 0.5, 50);
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.25 + i * 0.1, 0.22, 'triangle', 0.32));
    tone(1568, 0.8, 0.6, 'triangle', 0.3);
  };
  Snd.win = () => { // jingle festoso (motivo tradizionale)
    const E = 659, G = 784, C = 523, D = 587, F = 698;
    const seq = [[E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, .5], [E, 4], [F, 1], [F, 1], [F, 1.5], [F, .5], [F, 1], [E, 1], [E, 1], [E, .5], [E, .5], [G, 1], [G, 1], [F, 1], [D, 1], [C, 4]];
    let t = 0.2; seq.forEach(([f, d]) => { tone(f, t, d * 0.2, 'triangle', 0.3); tone(f / 2, t, d * 0.2, 'sine', 0.15); t += d * 0.21; });
  };
  Snd.splat = () => { noise(0, 0.28, 0.5, 700); tone(300, 0, 0.22, 'sine', 0.35, 70); };
  window.Snd = Snd;
})();
