// Âm thanh tổng hợp bằng Web Audio (không dùng file): chim hót, gà, búa, rìu, dế, mưa, lửa trại.
// Âm lượng nhỏ, giảm theo khoảng cách tới camera.

export class Sound {
  constructor() {
    try { this.on = localStorage.getItem('lrx-sound') !== 'off'; } catch (e) { this.on = true; }
    this.ctx = null; this.timers = { bird: 3, cluck: 4, cricket: 2, crackle: 0 };
    try { this.musicOn = localStorage.getItem('lrx-music') !== 'off'; } catch (e) { this.musicOn = true; }
    this.beat = 0; this.nextNote = 0; this.mi = 4;
    this.vol = { music: 0.6, sfx: 0.8 };
    try { Object.assign(this.vol, JSON.parse(localStorage.getItem('lrx-vol')) || {}); } catch (e) { /* mặc định */ }
  }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = this.on ? 0.7 * this.vol.sfx : 0; this.master.connect(c.destination);
      const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
      this.rain = c.createGain(); this.rain.gain.value = 0;
      src.connect(lp); lp.connect(this.rain); this.rain.connect(this.master); src.start();
      // Nhạc nền: bus riêng có tiếng vọng nhẹ
      this.music = c.createGain(); this.music.gain.value = this.musicOn ? 0.8 * this.vol.music : 0; this.music.connect(c.destination);
      const dl = c.createDelay(); dl.delayTime.value = 0.42;
      const fb = c.createGain(); fb.gain.value = 0.28;
      const wet = c.createGain(); wet.gain.value = 0.35;
      this.music.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(c.destination);
      this.nextNote = c.currentTime + 0.5;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  setVolume(k, v) {
    this.vol[k] = Math.max(0, Math.min(1, v));
    try { localStorage.setItem('lrx-vol', JSON.stringify(this.vol)); } catch (e) { /* không có bộ nhớ */ }
    if (this.master) this.master.gain.value = this.on ? 0.7 * this.vol.sfx : 0;
    if (this.music) this.music.gain.value = this.musicOn ? 0.8 * this.vol.music : 0;
  }
  toggleMusic() {
    this.musicOn = !this.musicOn;
    try { localStorage.setItem('lrx-music', this.musicOn ? 'on' : 'off'); } catch (e) { /* không có bộ nhớ */ }
    if (this.music) this.music.gain.value = this.musicOn ? 0.8 * this.vol.music : 0;
    return this.musicOn;
  }
  note(type, f, t, dur, vol, a) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    o.connect(g); g.connect(this.music); o.start(t); o.stop(t + a + dur + 0.1);
  }
  musicTick(night, winter) {
    const c = this.ctx, step = night > 0.5 ? 0.85 : 0.6;
    if (this.nextNote < c.currentTime) this.nextNote = c.currentTime + 0.05;
    const SCALE = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3, 784.0];
    const CHORDS = [[130.8, 196.0], [110.0, 164.8], [87.3, 130.8], [98.0, 146.8]];
    while (this.nextNote < c.currentTime + 0.4) {
      const t = this.nextNote, b = this.beat;
      if (b % 8 === 0) { const ch = CHORDS[(b / 8) % 4]; for (const f of ch) this.note('triangle', f, t, step * 7, 0.05, 1.2); }
      if (Math.random() < (night > 0.5 ? 0.35 : 0.55)) {
        this.mi = Math.max(0, Math.min(SCALE.length - 1, this.mi + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
        const f = SCALE[this.mi] * (winter ? 2 : 1);
        this.note(winter ? 'sine' : 'triangle', f, t, step * (winter ? 2.2 : 1.6), winter ? 0.05 : 0.06, 0.02);
        if (winter) this.note('sine', f * 2, t, step * 1.2, 0.015, 0.01);
      }
      this.nextNote += step; this.beat = (b + 1) % 32;
    }
  }
  toggle() {
    this.on = !this.on;
    try { localStorage.setItem('lrx-sound', this.on ? 'on' : 'off'); } catch (e) { /* không có bộ nhớ */ }
    if (this.master) this.master.gain.value = this.on ? 0.7 * this.vol.sfx : 0;
    return this.on;
  }
  env(g, t, peak, a, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  tone(type, f0, f1, t, dur, vol, a = 0.01) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this.env(g, t, vol, a, dur); o.connect(g); g.connect(this.master); o.start(t); o.stop(t + a + dur + 0.05);
  }
  noise(t, dur, vol, type, freq, q = 1) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
    this.env(g, t, vol, 0.003, dur); s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  // Phát một âm tại vị trí (x, z); listener là tâm camera.
  play(type, x, z, listener, gain = 1) {
    if (!this.on || !this.ctx || this.ctx.state !== 'running') return;
    let vol = gain;
    if (listener && x !== undefined) vol *= Math.max(0, 1 - Math.hypot(x - listener.x, z - listener.z) / 45);
    if (vol < 0.04) return;
    const t = this.ctx.currentTime + 0.01;
    if (type === 'bird') {
      const base = 2600 + Math.random() * 1400, n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) this.tone('sine', base, base * (1.25 + Math.random() * 0.3), t + i * 0.13, 0.08, 0.05 * vol);
    } else if (type === 'cluck') {
      for (let i = 0; i < 2; i++) this.tone('triangle', 520, 330, t + i * 0.16, 0.09, 0.06 * vol, 0.005);
    } else if (type === 'hammer') {
      this.noise(t, 0.05, 0.12 * vol, 'bandpass', 2400, 3); this.tone('sine', 900, 600, t, 0.06, 0.05 * vol, 0.002);
    } else if (type === 'chop') {
      this.tone('sine', 170, 80, t, 0.14, 0.14 * vol, 0.003); this.noise(t, 0.04, 0.08 * vol, 'bandpass', 1200, 2);
    } else if (type === 'mine') {
      this.noise(t, 0.06, 0.12 * vol, 'highpass', 3000); this.tone('square', 1400, 1100, t, 0.05, 0.02 * vol, 0.002);
    } else if (type === 'cricket') {
      for (let i = 0; i < 3; i++) this.tone('sine', 4300, 4250, t + i * 0.07, 0.035, 0.018 * vol, 0.004);
    } else if (type === 'crackle') {
      this.noise(t, 0.02 + Math.random() * 0.03, 0.08 * vol, 'highpass', 2500 + Math.random() * 2000);
    } else if (type === 'chime') {
      this.tone('sine', 880, 880, t, 0.5, 0.08 * vol); this.tone('sine', 1320, 1320, t + 0.12, 0.6, 0.06 * vol);
    } else if (type === 'coin') {
      this.tone('square', 1320, 1320, t, 0.05, 0.025 * vol, 0.002); this.tone('square', 1760, 1760, t + 0.06, 0.12, 0.025 * vol, 0.002);
    } else if (type === 'harvest') {
      this.tone('triangle', 660, 700, t, 0.08, 0.07 * vol, 0.004); this.tone('triangle', 990, 1050, t + 0.07, 0.12, 0.06 * vol, 0.004);
    } else if (type === 'pop') {
      this.tone('sine', 520, 980, t, 0.09, 0.07 * vol, 0.003);
    } else if (type === 'launch') {
      this.noise(t, 0.7, 0.05 * vol, 'bandpass', 1800, 0.8); this.tone('sine', 300, 1400, t, 0.7, 0.02 * vol, 0.05);
    } else if (type === 'firework') {
      this.noise(t, 0.35, 0.22 * vol, 'lowpass', 900, 0.7);
      for (let i = 0; i < 6; i++) this.noise(t + 0.15 + i * 0.07 + Math.random() * 0.05, 0.025, 0.06 * vol, 'highpass', 3500 + Math.random() * 2000);
    } else if (type === 'thunder') {
      this.noise(t, 2.2, 0.35 * vol, 'lowpass', 220, 0.7);
    }
  }
  update(dt, game, listener, wet, night) {
    if (this.ctx && this.musicOn && this.ctx.state === 'running') this.musicTick(night, game.season() === 3);
    if (!this.ctx || !this.on) return;
    this.rain.gain.value += ((game.weather === 'storm' ? 0.22 : 0.14) * wet - this.rain.gain.value) * Math.min(1, dt * 2);
    const T = this.timers, se = game.season(), rnd = (a, b) => a + Math.random() * (b - a);
    const near = () => ({ x: listener.x + rnd(-20, 20), z: listener.z + rnd(-20, 20) });
    if ((T.bird -= dt) <= 0) { T.bird = rnd(3, 9); if (night < 0.5 && wet < 0.3 && se !== 3) { const p = near(); this.play('bird', p.x, p.z, listener, 0.8); } }
    if ((T.cricket -= dt) <= 0) { T.cricket = rnd(0.6, 2); if (night > 0.6 && se !== 3 && wet < 0.3) { const p = near(); this.play('cricket', p.x, p.z, listener); } }
    if ((T.cluck -= dt) <= 0) {
      T.cluck = rnd(4, 9);
      const coops = game.buildings.filter(b => b.done && b.type === 'coop');
      if (coops.length && night < 0.7) { const b = coops[Math.floor(Math.random() * coops.length)]; this.play('cluck', b.x, b.z, listener); }
    }
    if (game.fest && (T.crackle -= dt) <= 0) { T.crackle = rnd(0.05, 0.3); this.play('crackle', game.fest.x, game.fest.z, listener, 0.8); }
  }
}
