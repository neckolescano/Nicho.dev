/* Nicho.dev — sound effects.
   Every sound is synthesised with the Web Audio API (no files to download), kept short and quiet.
   Nothing plays until the visitor has clicked or pressed a key, and the choice to mute is remembered.
   Use: ndSfx.play('tick') · ndSfx.on · ndSfx.toggle() · ndSfx.onChange = fn */
(() => {
  const KEY = 'nd-sound';
  let on = true;
  try { on = localStorage.getItem(KEY) !== 'off'; } catch {}
  let ctx = null, master = null, noiseBuf = null, unlocked = false;
  const listeners = new Set();

  const init = () => {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ctx = new AC();
    // a gentle chain: everything goes through one soft low-pass and a limiter, so no sound is ever harsh or loud
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 6; comp.attack.value = .003; comp.release.value = .15;
    master = ctx.createGain(); master.gain.value = .55;
    master.connect(lp); lp.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  };
  const unlock = () => {
    const first = !unlocked;
    unlocked = true;
    if (first) setTimeout(() => listeners.forEach(f => f(on)), 0);
    if (!on) return;
    init(); if (ctx && ctx.state === 'suspended') ctx.resume();
  };
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, unlock, { capture: true, passive: true }));

  /* ---------- building blocks ---------- */
  const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const tone = (t, { f = 440, f2, type = 'sine', a = .004, d = .12, v = .2, pan = 0, out } = {}) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
    o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + a + d);
    env(g, t, a, v, d); o.connect(g); route(g, pan, out); o.start(t); o.stop(t + a + d + .05);
  };
  const noise = (t, { type = 'bandpass', f = 1200, f2, q = 1, a = .003, d = .08, v = .2, pan = 0, out } = {}) => {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = .9 + Math.random() * .2;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + a + d);
    const g = ctx.createGain(); env(g, t, a, v, d);
    s.connect(fl); fl.connect(g); route(g, pan, out);
    s.start(t, Math.random() * .5); s.stop(t + a + d + .05);
  };
  const route = (node, pan, out) => {
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; node.connect(p); p.connect(out || master); }
    else node.connect(out || master);
  };
  const r = (a, b) => a + Math.random() * (b - a);

  /* ---------- the sounds ---------- */
  const S = {
    // interface
    tick: (t, o) => { noise(t, { type: 'highpass', f: 4000, d: .018, v: .12 * (o.v || 1) }); tone(t, { f: 2200, type: 'triangle', d: .02, v: .03 }); },
    click: t => { noise(t, { f: 2600, q: 2, d: .025, v: .22 }); tone(t, { f: 900, f2: 600, d: .04, v: .05 }); },
    open: t => { noise(t, { f: 500, f2: 2400, q: .8, a: .05, d: .28, v: .13 }); tone(t + .05, { f: 520, f2: 780, d: .18, v: .035 }); },
    close: t => { noise(t, { f: 2400, f2: 500, q: .8, a: .03, d: .24, v: .12 }); tone(t + .02, { f: 700, f2: 460, d: .16, v: .03 }); },
    whoosh: (t, o) => { const d = o.d || .55; noise(t, { f: 260, f2: 1900, q: .7, a: d * .45, d: d * .55, v: .16 * (o.v || 1) }); noise(t + d * .2, { type: 'lowpass', f: 400, f2: 160, a: d * .3, d: d * .6, v: .1 * (o.v || 1) }); },
    // hovering a row: a soft, short note; each row is a step higher, so moving down the list plays a little scale
    hover: (t, o) => { const f = o.f || 1200; tone(t, { f, d: .07, v: .03 }); tone(t, { f: f * 2, d: .04, v: .008 }); noise(t, { type: 'highpass', f: 6000, d: .01, v: .025 }); },
    // object sounds in Tinta Studio
    hoot: t => { [[392, 0], [330, .32]].forEach(([f, d]) => { const o = ctx.createOscillator(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain(); o.frequency.value = f; lfo.frequency.value = 6; lg.gain.value = 6; lfo.connect(lg); lg.connect(o.frequency); env(g, t + d, .05, .07, .26); o.connect(g); route(g); o.start(t + d); lfo.start(t + d); o.stop(t + d + .4); lfo.stop(t + d + .4); }); },
    clap: t => { noise(t, { f: 2200, q: .9, a: .001, d: .05, v: .35 }); tone(t, { f: 230, f2: 120, a: .001, d: .07, v: .14 }); noise(t + .006, { type: 'highpass', f: 5000, d: .02, v: .12 }); },
    fan: t => { noise(t, { type: 'bandpass', f: 300, f2: 1400, q: 2, a: .5, d: .5, v: .06 }); tone(t, { f: 180, f2: 620, type: 'sawtooth', a: .5, d: .45, v: .006 }); },
    scribble: t => { for (let i = 0; i < 9; i++) noise(t + i * r(.035, .06), { type: 'bandpass', f: r(3200, 5200), q: 3, a: .008, d: r(.025, .05), v: r(.05, .09) }); },
    jingle: t => { [2637, 3136, 2794, 3520].forEach((f, i) => tone(t + i * .045 + r(0, .015), { f, type: 'triangle', d: r(.18, .3), v: .025, pan: r(-.3, .3) })); },
    copy: t => { tone(t, { f: 880, d: .07, v: .05 }); tone(t + .08, { f: 1320, d: .14, v: .05 }); },
    // the opening: a soft, open chord that swells and fades, with a little air on top
    intro: t => { [[131, 0], [196, .06], [262, .12], [330, .2], [392, .28], [523, .4]].forEach(([f, d], i) => { tone(t + d, { f, a: .35, d: 2.2 - i * .15, v: .045 }); tone(t + d, { f: f * 1.004, a: .4, d: 2 - i * .15, v: .02, pan: i % 2 ? .3 : -.3 }); }); noise(t, { f: 900, f2: 3000, q: .5, a: .6, d: 1.2, v: .04 }); tone(t + .7, { f: 1568, a: .05, d: .9, v: .015 }); },
    swish: t => noise(t, { f: 1800, f2: 3400, q: 1.2, a: .025, d: .12, v: .09 }),
    // paper and objects
    paper: (t, o) => { const n = o.n || 3; for (let i = 0; i < n; i++) noise(t + i * r(.018, .04), { type: 'highpass', f: r(2500, 4200), d: r(.03, .07), v: r(.06, .12) }); noise(t, { f: 900, q: .6, a: .02, d: .12, v: .05 }); },
    pick: t => { noise(t, { type: 'highpass', f: 3000, d: .05, v: .08 }); tone(t, { f: 320, f2: 420, d: .06, v: .05 }); },
    drop: t => { tone(t, { f: 160, f2: 70, a: .002, d: .1, v: .2 }); noise(t, { type: 'lowpass', f: 900, d: .06, v: .1 }); },
    pin: t => { tone(t, { f: 3100, type: 'triangle', a: .001, d: .09, v: .05 }); noise(t, { type: 'highpass', f: 5000, d: .015, v: .09 }); tone(t + .005, { f: 210, f2: 120, d: .05, v: .08 }); },
    drawerOpen: t => { for (let i = 0; i < 7; i++) noise(t + i * .07, { f: r(220, 380), q: 2.5, d: .06, v: r(.06, .1) }); noise(t, { type: 'lowpass', f: 300, a: .1, d: .5, v: .09 }); tone(t + .55, { f: 120, f2: 70, d: .09, v: .12 }); },
    drawerClose: t => { for (let i = 0; i < 5; i++) noise(t + i * .055, { f: r(220, 380), q: 2.5, d: .05, v: r(.06, .1) }); tone(t + .34, { f: 140, f2: 60, d: .12, v: .2 }); noise(t + .34, { type: 'lowpass', f: 700, d: .07, v: .14 }); },
    // switches
    switchOn: t => { noise(t, { f: 3000, q: 3, d: .012, v: .3 }); tone(t, { f: 1400, type: 'square', d: .012, v: .03 }); noise(t + .03, { f: 1800, q: 3, d: .015, v: .2 }); },
    switchOff: t => { noise(t, { f: 1800, q: 3, d: .015, v: .25 }); noise(t + .025, { f: 2800, q: 3, d: .01, v: .18 }); },
    hum: t => { tone(t, { f: 100, d: .5, a: .05, v: .02 }); tone(t, { f: 200, d: .4, a: .05, v: .012 }); },
    // the phone
    key: (t, o) => { const f = [941, 697, 697, 697, 770, 770, 770, 852, 852, 852][+o.k] || 800; tone(t, { f, d: .07, v: .06 }); tone(t, { f: f * 1.5, d: .06, v: .025 }); noise(t, { type: 'highpass', f: 5000, d: .01, v: .05 }); },
    wrong: t => { tone(t, { f: 210, type: 'square', d: .09, v: .035 }); tone(t + .12, { f: 170, type: 'square', d: .14, v: .035 }); },
    unlock: t => { [784, 988, 1175, 1568].forEach((f, i) => tone(t + i * .075, { f, d: .5, v: .07 - i * .008 })); tone(t, { f: 392, d: .6, v: .03 }); },
    app: t => { tone(t, { f: 660, f2: 990, d: .09, v: .05 }); noise(t, { type: 'highpass', f: 4500, d: .02, v: .05 }); },
    sparkle: (t, o) => { const n = o.n || 12; for (let i = 0; i < n; i++) tone(t + i * r(.05, .11), { f: [1319, 1568, 1760, 2093, 2349, 2637][Math.floor(r(0, 6))], d: r(.25, .5), v: r(.025, .05), pan: r(-.6, .6) }); },
    love: t => { [523, 659, 784, 1047].forEach((f, i) => tone(t + i * .12, { f, d: .7, v: .06 })); },
    // the laptop and the plant
    boot: t => { [262, 330, 392, 523].forEach((f, i) => tone(t + i * .06, { f, a: .04, d: 1.1, v: .045 })); tone(t + .3, { f: 1047, a: .02, d: .6, v: .02 }); },
    exit: t => { [523, 392, 262].forEach((f, i) => tone(t + i * .07, { f, a: .02, d: .35, v: .04 })); },
    pop: t => { tone(t, { f: 280, f2: 760, a: .002, d: .1, v: .12 }); noise(t, { type: 'highpass', f: 3000, d: .02, v: .05 }); },
    grow: t => { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(t + i * .05, { f, type: 'square', a: .002, d: .05, v: .018 })); },
    win: t => { tone(t, { f: 880, f2: 1320, d: .08, v: .04 }); },
    step: t => { noise(t, { type: 'lowpass', f: 600, d: .05, v: .1 }); tone(t, { f: 110, f2: 80, d: .06, v: .08 }); }
  };

  const last = {};
  const play = (name, o = {}) => {
    if (!on || !unlocked || !S[name]) return;
    if (!init()) return;
    if (ctx.state === 'suspended') ctx.resume();
    // the same sound fired twice within a few milliseconds plays once
    const now = performance.now(); if (last[name] && now - last[name] < (o.gap || 40)) return; last[name] = now;
    try { S[name](ctx.currentTime + .005 + (o.delay || 0), o); } catch (e) { if (window.__sfxDebug) throw e; }
  };
  const set = v => {
    on = !!v;
    try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch {}
    if (on) { unlocked = true; init(); ctx && ctx.resume(); } else if (ctx) ctx.suspend();
    listeners.forEach(f => f(on));
    document.querySelectorAll('[data-sound-toggle]').forEach(b => paintBtn(b));
  };
  const paintBtn = b => { b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', on ? 'Sound on, click to mute' : 'Sound off, click to turn on'); b.classList.toggle('off', !on); };

  window.ndSfx = {
    play, get on() { return on; }, get ready() { return unlocked; }, set, toggle: () => set(!on),
    listen: f => listeners.add(f),
    // the toggle: a small speaker with bars that move while sound is on
    icon: '<svg viewBox="0 0 24 24" aria-hidden="true" class="snd-ico"><path d="M4 9.5h3.2L11.5 6v12l-4.3-3.5H4z" fill="currentColor"/><g class="snd-bars" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none"><path class="b1" d="M15 10v4"/><path class="b2" d="M17.8 8.5v7"/><path class="b3" d="M20.6 10.5v3"/></g><path class="snd-x" d="M15.5 9.5l5 5m0-5l-5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none"/></svg>',
    wire: root => (root || document).querySelectorAll('[data-sound-toggle]').forEach(b => {
      if (b.dataset.wired) return; b.dataset.wired = '1'; paintBtn(b);
      b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); unlocked = true; set(!on); if (on) play('switchOn'); });
    })
  };
})();
