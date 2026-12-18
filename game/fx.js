// fx.js — juice: a particle canvas over the table and tiny WebAudio chimes.
// Everything is synthesised in code; the game ships no audio or image files.

let canvas, ctx, particles = [], raf = 0;
let audio = null, muted = false;

export function initFx(el) {
  canvas = el;
  ctx = canvas.getContext('2d');
  resize();
  addEventListener('resize', resize);
}
function resize() {
  canvas.width = innerWidth;
  canvas.height = innerHeight;
}

export function burst(x, y, color, n = 26, power = 5) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.4 + Math.random()) * power;
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2,
      life: 1, decay: 0.012 + Math.random() * 0.02,
      size: 2 + Math.random() * 5, color,
      bubble: Math.random() < 0.4,
    });
  }
  if (!raf) tick();
}

export function confettiRain() {
  const colors = ['#f59e0b', '#0d9488', '#65a30d', '#7c3aed', '#f43f5e', '#38bdf8'];
  for (let i = 0; i < 160; i++) {
    particles.push({
      x: Math.random() * canvas.width, y: -20 - Math.random() * 240,
      vx: (Math.random() - 0.5) * 2, vy: 2 + Math.random() * 3,
      life: 1, decay: 0.004, size: 3 + Math.random() * 6,
      color: colors[i % colors.length], bubble: false,
    });
  }
  if (!raf) tick();
}

function tick() {
  raf = requestAnimationFrame(tick);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  particles = particles.filter((p) => p.life > 0);
  if (!particles.length) { cancelAnimationFrame(raf); raf = 0; return; }
  for (const p of particles) {
    p.x += p.vx; p.y += p.vy;
    p.vy += p.bubble ? -0.05 : 0.12;
    p.life -= p.decay;
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.strokeStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    if (p.bubble) ctx.stroke(); else ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function floatText(x, y, text, color = '#be123c', big = false) {
  const el = document.createElement('div');
  el.className = 'float-text' + (big ? ' big' : '');
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.color = color;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1250);
}

function tone(freq, dur = 0.14, type = 'sine', gain = 0.08, when = 0) {
  if (muted) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    const t = audio.currentTime + when;
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(audio.destination);
    osc.start(t); osc.stop(t + dur);
  } catch { /* sound is decoration; never break the duel */ }
}

export const sfx = {
  play: () => { tone(520, 0.1, 'triangle'); tone(780, 0.12, 'triangle', 0.06, 0.06); },
  spell: () => { tone(880, 0.16, 'sine'); tone(1174, 0.2, 'sine', 0.05, 0.08); },
  push: () => tone(240, 0.22, 'sawtooth', 0.035),
  hit: () => tone(150, 0.12, 'square', 0.05),
  bell: (level = 2) => {
    tone(659, 0.5, 'sine', 0.09);
    tone(988, 0.5, 'sine', 0.05, 0.02);
    if (level >= 3) tone(1318, 0.6, 'sine', 0.06, 0.05);
  },
  win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.09, i * 0.13)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, 'triangle', 0.08, i * 0.16)),
  toggleMute: () => { muted = !muted; return muted; },
};
