/**
 * GameHub — effets : son, vibration, confettis de victoire.
 */
import { randInt } from "./random-core.js";

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Son et vibration ---------- */

let audio = null;
function tone(freq, duration = 0.08, type = "triangle", gain = 0.06, delay = 0) {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g).connect(audio.destination);
    osc.start(t0);
    osc.stop(t0 + duration);
  } catch {
    /* audio indisponible : on ignore */
  }
}

/** kind : "tap" | "error" | "ok" | "win" */
export function feedback(enabled, kind = "tap") {
  if (!enabled) return;
  if (kind === "tap") {
    navigator.vibrate?.(8);
    tone(620, 0.04, "triangle", 0.03);
  } else if (kind === "error") {
    navigator.vibrate?.([30, 40, 30]);
    tone(220, 0.16, "sawtooth", 0.04);
  } else if (kind === "ok") {
    navigator.vibrate?.(20);
    tone(880, 0.1, "sine", 0.06);
  } else {
    navigator.vibrate?.([30, 50, 30, 50, 60]);
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, "sine", 0.07, i * 0.11));
  }
}

/* ---------- Confettis ---------- */

export function confetti(canvas, colors) {
  if (reducedMotion()) return;
  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  ctx.scale(dpr, dpr);
  canvas.classList.add("on");
  const parts = Array.from({ length: 140 }, () => ({
    x: innerWidth / 2 + (randInt(200) - 100),
    y: innerHeight / 3,
    vx: (randInt(1000) / 1000 - 0.5) * 14,
    vy: -(4 + randInt(1000) / 100),
    s: 5 + randInt(6),
    r: randInt(360),
    vr: randInt(20) - 10,
    c: colors[randInt(colors.length)],
  }));
  const start = performance.now();
  const frame = (t) => {
    const elapsed = t - start;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.28;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.r * Math.PI) / 180);
      ctx.fillStyle = p.c;
      ctx.globalAlpha = Math.max(0, 1 - elapsed / 2600);
      ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    }
    if (elapsed < 2600) requestAnimationFrame(frame);
    else {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.classList.remove("on");
    }
  };
  requestAnimationFrame(frame);
}
