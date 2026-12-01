const SFX = (() => {
  const SRC = {
    lane: 'assets/audio/degistiren.mp3',
    mode: 'assets/audio/boostlu_poci.mp3',
    ders: 'assets/audio/rockstarbradar.mp3',
    jole: 'assets/audio/jole_music.mp3',
    alo: 'assets/audio/nefes_kahkaha.mp3',
    hickirik: 'assets/audio/hickirik.mp3?v=2',
    infazScare: 'assets/audio/infaz-jumpscare.mp3',
    yavuz: 'assets/audio/yavuz.mp3',
    music1: 'assets/audio/music1.mp3',
    music2: 'assets/audio/music2.mp3'
  };
  let enabled = true;
  let ac = null;
  // Yılbaşı arka plan müziği: efektlerden bağımsız, kısık sesle döngüde çalar (stopAll() ona dokunmaz)
  const BGM_SRC = 'assets/audio/arka_plan.mp3?v=2';   // ?v= : eski (bozuk) dosyanın tarayıcı/SW önbelleğinde kalmasını engeller
  const BGM_VOL = 0.2, BGM_DUCK = 0.05;
  let bgm = null, bgmDuckT = null, bgmFails = 0;
  function bgmStart() {
    if (!enabled || document.hidden) return;
    try {
      if (!bgm) {
        bgm = new Audio(BGM_SRC);
        bgm.loop = true;
        bgm.volume = BGM_VOL;
        bgm.preload = 'auto';
        bgm.addEventListener('error', () => {            // dosya bozuk/eksikse sessizce yutma, bir sonraki dokunuşta baştan dene
          console.warn('[bgm] arka_plan.mp3 yüklenemedi', bgm && bgm.error);
          bgm = null;
          bgmFails++;
        });
      }
      if (bgmFails < 5 && bgm.paused) {
        const pr = bgm.play();
        if (pr && pr.catch) pr.catch(err => { if (err && err.name !== 'NotAllowedError') console.warn('[bgm] play hatası', err); });
      }
    } catch (e) {}
  }
  function bgmStop() { if (bgm) { try { bgm.pause(); } catch (e) {} } }
  function duck(ms) {                                  // gürültülü efektlerde müzik kısılır, sonra yavaşça geri gelir
    if (!bgm) return;
    clearTimeout(bgmDuckT);
    bgm.volume = BGM_DUCK;
    bgmDuckT = setTimeout(() => {
      const t0 = performance.now();
      const step = now => {
        const k = Math.min(1, (now - t0) / 900);
        if (bgm) bgm.volume = BGM_DUCK + (BGM_VOL - BGM_DUCK) * k;
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }, ms);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) bgmStop(); else bgmStart();
  });
  const shots = new Set();
  const loops = new Set();

  function ensure() {
    if (!ac) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      try { ac = new C(); } catch (e) { return null; }
    }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    return ac;
  }
  const unlock = () => { ensure(); bgmStart(); };
  ['pointerdown', 'pointerup', 'click', 'touchend', 'keydown'].forEach(ev => addEventListener(ev, unlock, true));
  function play(key, { volume = 0.9, rate = 1 } = {}) {
    if (!enabled || !SRC[key]) return null;
    ensure();
    try {
      const a = new Audio(SRC[key]);
      a.volume = Math.max(0, Math.min(1, volume));
      a.playbackRate = rate;
      a.preload = 'auto';
      a.play().catch(() => {});
      if (key === 'infazScare') duck(9000);
      shots.add(a);
      a.addEventListener('ended', () => shots.delete(a));
      return a;
    } catch (e) { return null; }
  }

  function loop(key, { volume = 0.85 } = {}) {
    if (!enabled || !SRC[key]) return { el: null, stop() {} };
    ensure();
    let a;
    try {
      a = new Audio(SRC[key]);
      a.loop = true;
      a.volume = Math.max(0, Math.min(1, volume));
      a.play().catch(() => {});
      loops.add(a);
    } catch (e) { return { el: null, stop() {} }; }
    return {
      el: a,
      stop(ms = 250) {
        loops.delete(a);
        if (ms <= 0) { try { a.pause(); a.currentTime = 0; } catch (e) {} return; }
        const t0 = performance.now();
        const v0 = a.volume;
        const step = now => {
          const k = Math.min(1, (now - t0) / ms);
          a.volume = Math.max(0, v0 * (1 - k));
          if (k < 1) requestAnimationFrame(step);
          else { try { a.pause(); a.currentTime = 0; } catch (e) {} }
        };
        requestAnimationFrame(step);
      }
    };
  }

  function stopAll() {
    shots.forEach(a => { try { a.pause(); a.currentTime = 0; } catch (e) {} });
    shots.clear();
    loops.forEach(a => { try { a.pause(); a.currentTime = 0; } catch (e) {} });
    loops.clear();
  }

  function setEnabled(v) {
    enabled = !!v;
    if (!enabled) { stopAll(); bgmStop(); } else bgmStart();
  }

  function tone(f1, f2, dur, type, vol, delay = 0) {
    if (!enabled) return;
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const gn = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t0 + dur);
    gn.gain.setValueAtTime(0.0001, t0);
    gn.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(gn).connect(c.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  function noiseBurst(dur, vol, cutoff = 1400) {
    if (!enabled) return;
    const c = ensure();
    if (!c) return;
    const n = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, n, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 1.6);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    const gn = c.createGain();
    gn.gain.value = vol;
    src.connect(f).connect(gn).connect(c.destination);
    src.start();
  }

  function effect(name) {
    if (!enabled) return;
    if (name === 'scare' || name === 'kidStatic' || name === 'kidGrab') duck(3200);
    switch (name) {
      case 'jump': tone(300, 640, 0.16, 'square', 0.09); break;
      case 'coin':
        tone(880, 880, 0.07, 'sine', 0.1);
        tone(1320, 1320, 0.12, 'sine', 0.07, 0.06);
        break;
      case 'crash':
        noiseBurst(0.4, 0.32, 900);
        tone(150, 45, 0.5, 'sawtooth', 0.16);
        break;
      case 'smash':
        noiseBurst(0.18, 0.18, 1600);
        tone(220, 90, 0.18, 'square', 0.08);
        break;
      case 'pickup':
        tone(523, 523, 0.09, 'triangle', 0.12);
        tone(659, 659, 0.09, 'triangle', 0.12, 0.08);
        tone(784, 784, 0.16, 'triangle', 0.12, 0.16);
        break;
      case 'mode':
        tone(392, 392, 0.12, 'triangle', 0.12);
        tone(523, 523, 0.12, 'triangle', 0.12, 0.1);
        tone(659, 659, 0.12, 'triangle', 0.12, 0.2);
        tone(784, 784, 0.28, 'triangle', 0.13, 0.3);
        break;
      case 'win':
        tone(523, 523, 0.1, 'square', 0.1);
        tone(659, 659, 0.1, 'square', 0.1, 0.09);
        tone(784, 784, 0.1, 'square', 0.1, 0.18);
        tone(1047, 1047, 0.34, 'square', 0.11, 0.27);
        break;
      case 'resume':
        tone(440, 880, 0.28, 'triangle', 0.12);
        break;
      case 'whoosh':
        noiseBurst(0.5, 0.16, 2600);
        tone(180, 720, 0.45, 'sawtooth', 0.07);
        break;
      case 'punch':
        noiseBurst(0.2, 0.36, 1000);
        tone(130, 44, 0.3, 'sawtooth', 0.22);
        break;
      case 'swing':
        noiseBurst(0.1, 0.1, 3200);
        tone(640, 220, 0.14, 'triangle', 0.05);
        break;
      case 'seyit':
        tone(55, 32, 1.1, 'sawtooth', 0.2);
        tone(196, 98, 0.7, 'square', 0.05);
        noiseBurst(0.25, 0.18, 500);
        break;
      case 'lose':
        tone(320, 120, 0.5, 'sawtooth', 0.1);
        break;
      case 'bossWarn':
        for (let i = 0; i < 4; i++) {
          tone(660, 660, 0.2, 'sawtooth', 0.07, i * 0.34);
          tone(440, 440, 0.2, 'sawtooth', 0.07, i * 0.34 + 0.17);
        }
        break;
      case 'bossRumble':
        tone(48, 30, 1.6, 'sawtooth', 0.14);
        noiseBurst(1.4, 0.12, 300);
        break;
      case 'bossSlam':
        noiseBurst(0.7, 0.5, 800);
        tone(110, 28, 1.0, 'sawtooth', 0.32);
        tone(60, 26, 1.3, 'sine', 0.38);
        break;
      case 'bossTitle':
        tone(98, 98, 0.9, 'sawtooth', 0.12);
        tone(147, 147, 0.9, 'square', 0.06);
        tone(196, 196, 0.9, 'square', 0.05);
        noiseBurst(0.3, 0.2, 2500);
        break;
      case 'bossThrow':
        noiseBurst(0.14, 0.14, 3400);
        tone(520, 180, 0.2, 'triangle', 0.07);
        break;
      case 'bossHit':
        noiseBurst(0.3, 0.42, 2000);
        tone(520, 110, 0.35, 'square', 0.14);
        tone(180, 50, 0.45, 'sawtooth', 0.18);
        break;
      case 'bossOuch':
        tone(260, 90, 0.3, 'sawtooth', 0.12);
        break;
      case 'bossRage':
        tone(70, 35, 1.2, 'sawtooth', 0.25);
        tone(140, 70, 1.2, 'square', 0.08);
        noiseBurst(0.5, 0.2, 600);
        break;
      case 'orb':
        tone(784, 784, 0.07, 'triangle', 0.12);
        tone(1175, 1175, 0.07, 'triangle', 0.12, 0.06);
        tone(1568, 1568, 0.14, 'triangle', 0.12, 0.12);
        break;
      case 'shatter':
        noiseBurst(0.6, 0.45, 7000);
        tone(180, 40, 0.8, 'sawtooth', 0.22);
        for (let i = 0; i < 9; i++) {
          setTimeout(() => {
            noiseBurst(0.12, 0.2, 7000);
            tone(1800 + Math.random() * 2200, 600, 0.14, 'triangle', 0.05);
          }, 40 + i * 70);
        }
        break;
      case 'bossWin':
        [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.16, 'square', 0.09, i * 0.13));
        break;
      case 'slide': noiseBurst(0.18, 0.15, 1800); break;
      case 'zil':
        for (let i = 0; i < 4; i++) { tone(1568, 1568, 0.3, 'sine', 0.14, i * 0.22); tone(2093, 2093, 0.3, 'sine', 0.1, i * 0.22); }
        break;
      case 'kidNear':
        tone(46, 38, 1.8, 'sawtooth', 0.16);
        noiseBurst(1.2, 0.1, 500);
        break;
      case 'kidStatic':
        noiseBurst(2.4, 0.22, 3000);
        tone(52, 40, 2.4, 'sawtooth', 0.2);
        tone(880, 860, 2.2, 'sine', 0.025);
        break;
      case 'kidGrab':
        noiseBurst(0.5, 0.5, 1200);
        tone(120, 30, 0.8, 'sawtooth', 0.35);
        tone(900, 200, 0.6, 'square', 0.12);
        break;
      case 'scare':
        noiseBurst(1.7, 0.95, 6500);
        tone(880, 1760, 1.0, 'sawtooth', 0.5);
        tone(1320, 400, 1.2, 'square', 0.4);
        tone(1760, 1100, 1.5, 'sawtooth', 0.35);
        tone(60, 30, 1.8, 'sawtooth', 0.5);
        break;
      case 'ui': tone(660, 880, 0.08, 'square', 0.06); break;
      default: break;
    }
  }

  return { play, loop, stopAll, setEnabled, effect, tone, noise: noiseBurst, bgm: bgmStart, duck };
})();
