// Ambient background per design on one fixed canvas behind the app, plus small
// celebrations: a burst on every correct answer and a bigger one at lesson end.
// Pauses while the tab is hidden; draws one still frame when motion is reduced.
import { store } from '../core/store.js';
import { reducedMotion } from '../core/util.js';

const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Seeded random (mulberry32) so still frames always show the same composition. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const span = (rnd, lo, hi) => lo + rnd() * (hi - lo);
/** Particle count scales with screen area, like the falling-leaves density table. */
const areaK = (W, H) => clamp(Math.sqrt((W * H) / (1440 * 900)), 0.5, 1.3);

function glowSprite(color, size = 48) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, color);
  gr.addColorStop(0.25, color.replace(/[\d.]+\)$/, '0.45)'));
  gr.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  x.fillStyle = gr;
  x.fillRect(0, 0, size, size);
  return c;
}

// ---------------------------------------------------------------- Sakura petals
function petals({ dark }) {
  const faces = dark ? ['#F6B3C8', '#F9C9D8', '#EFA0BA', '#FFD9E5'] : ['#F2A7BD', '#F6C0CF', '#EC94AF', '#F8D0DB'];
  const backs = dark ? ['#B98D9E', '#C7A0AE', '#AD8193', '#D3B2BE'] : ['#F1D6DD', '#F4E1E6', '#EAC9D2', '#F6E6EA'];
  // Bake each petal once: a brighter face and a paler back; the tumble flips between them.
  const sprite = (fill) => {
    const S = 64;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    x.translate(S / 2, S / 2);
    x.scale(S / 40, S / 40);
    x.beginPath();
    x.moveTo(0, 18);
    x.bezierCurveTo(-11, 10, -13, -4, -6, -15);
    x.lineTo(0, -11);
    x.lineTo(6, -15);
    x.bezierCurveTo(13, -4, 11, 10, 0, 18);
    x.closePath();
    x.fillStyle = fill;
    x.fill();
    x.strokeStyle = dark ? 'rgba(255,255,255,0.18)' : 'rgba(194,65,106,0.16)';
    x.lineWidth = 0.8;
    x.beginPath();
    x.moveTo(0, 16);
    x.lineTo(0, -7);
    x.stroke();
    return c;
  };
  const face = faces.map(sprite);
  const back = backs.map(sprite);
  let leaves = [];
  let bits = [];
  let rnd = rng(3);

  const petal = (r, sp, W, H) => ({
    x: r() * W, y: r() * H,
    size: 22 * span(r, sp.s[0], sp.s[1]),
    fall: span(r, sp.f[0], sp.f[1]),
    spin: r() * TAU, spinRate: span(r, 0.7, 1.9) * (r() < 0.5 ? -1 : 1),
    roll: r() * TAU, rollRate: span(r, -0.5, 0.5),
    slip: span(r, 14, 38), alpha: span(r, sp.a[0], sp.a[1]),
    c: Math.floor(r() * 4),
  });

  const flying = (x, y, vx, vy, life) => ({
    x, y, vx, vy, size: 14 + Math.random() * 12,
    spin: Math.random() * TAU, spinRate: (2 + Math.random() * 3) * (Math.random() < 0.5 ? -1 : 1),
    roll: Math.random() * TAU, rollRate: (Math.random() - 0.5) * 3,
    slip: 20, alpha: 0.95, c: Math.floor(Math.random() * 4), t: 0, life,
  });

  return {
    build(W, H) {
      rnd = rng(3);
      const k = areaK(W, H);
      const specs = [
        { n: 20, s: [0.3, 0.5], f: [16, 30], a: [0.24, 0.42] },
        { n: 22, s: [0.5, 0.85], f: [30, 56], a: [0.5, 0.8] },
        { n: 4, s: [1.0, 1.35], f: [58, 84], a: [0.32, 0.5] },
      ];
      leaves = [];
      specs.forEach((sp) => {
        const n = Math.max(1, Math.round(sp.n * k));
        for (let i = 0; i < n; i++) leaves.push(petal(rnd, sp, W, H));
      });
    },
    step(dt, W, H) {
      for (const l of leaves) {
        l.spin += l.spinRate * dt;
        l.roll += l.rollRate * dt;
        // Sideways slip follows the tumble: fastest when the petal turns edge-on.
        l.x += Math.sin(l.spin) * l.slip * dt;
        l.y += l.fall * dt;
        if (l.y > H + 30) { l.y = -30 - rnd() * 60; l.x = rnd() * W; }
        if (l.x < -30) l.x += W + 60;
        else if (l.x > W + 30) l.x -= W + 60;
      }
      if (bits.length) {
        bits = bits.filter((b) => (b.t += dt) < b.life);
        for (const b of bits) {
          b.vy += (b.float ? 30 : 260) * dt;
          if (b.float) { b.vx *= 0.99; b.vy = Math.min(b.vy, 90); b.x += Math.sin(b.spin) * b.slip * dt; }
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.spin += b.spinRate * dt;
          b.roll += b.rollRate * dt;
        }
      }
    },
    draw(g) {
      const all = bits.length ? leaves.concat(bits) : leaves;
      for (const l of all) {
        const cs = Math.cos(l.spin);
        g.save();
        g.translate(l.x, l.y);
        g.rotate(l.roll);
        g.scale(cs, 1);
        g.globalAlpha = l.life ? l.alpha * Math.min(1, 2 * (1 - l.t / l.life)) : l.alpha;
        g.drawImage(cs < 0 ? back[l.c] : face[l.c], -l.size / 2, -l.size / 2, l.size, l.size);
        g.restore();
      }
    },
    burst(x, y) {
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
        const v = 140 + Math.random() * 120;
        bits.push(flying(x, y, Math.cos(a) * v, Math.sin(a) * v, 1.1 + Math.random() * 0.5));
      }
    },
    celebrate(W) {
      for (let i = 0; i < 46; i++) {
        const b = flying(Math.random() * W, -20 - Math.random() * 160, (Math.random() - 0.5) * 60, 40 + Math.random() * 60, 3.2 + Math.random() * 1.4);
        b.float = true;
        b.slip = 30 + Math.random() * 30;
        b.size = 18 + Math.random() * 14;
        bits.push(b);
      }
    },
  };
}

// ---------------------------------------------------------------- Galaxis stars
function stars() {
  const glow = {
    white: glowSprite('rgba(235,240,255,1)'),
    blue: glowSprite('rgba(120,180,255,1)'),
    gold: glowSprite('rgba(255,232,120,1)'),
  };
  let pts = [];
  let sparks = [];
  let shooter = null;
  let nextShoot = 7;
  let warpClock = -1; // < 0: no jump running
  let warp = 0;
  let rnd = rng(11);
  const tint = (r) => (r < 0.12 ? '#9FC3FF' : r < 0.2 ? '#FFE9B0' : '#FFFFFF');

  const respawnCenter = (p, W, H) => {
    const a = Math.random() * TAU;
    const d = 10 + Math.random() * Math.min(W, H) * 0.18;
    p.x = W / 2 + Math.cos(a) * d;
    p.y = H / 2 + Math.sin(a) * d;
  };

  return {
    build(W, H) {
      rnd = rng(11);
      const k = areaK(W, H);
      pts = [];
      const layer = (n, s, a, v, glowy) => {
        for (let i = 0; i < Math.round(n * k); i++) {
          const r = rnd();
          pts.push({ x: rnd() * W, y: rnd() * H, s: span(rnd, s[0], s[1]), a: span(rnd, a[0], a[1]), tw: rnd() * TAU, twr: span(rnd, 0.6, 2.2), v: span(rnd, v[0], v[1]), c: tint(r), glow: glowy ? (r < 0.3 ? glow.blue : r < 0.45 ? glow.gold : glow.white) : null });
        }
      };
      layer(170, [0.5, 0.9], [0.25, 0.55], [1.5, 3], false);
      layer(70, [0.9, 1.5], [0.5, 0.85], [4, 7], false);
      layer(16, [1.4, 2.2], [0.75, 1], [8, 12], true);
    },
    step(dt, W, H) {
      if (warpClock >= 0) {
        warpClock += dt;
        warp = warpClock < 0.5 ? warpClock / 0.5 : warpClock < 1.1 ? 1 : Math.max(0, 1 - (warpClock - 1.1) / 0.8);
        if (warpClock > 1.9) { warpClock = -1; warp = 0; }
      }
      const cx = W / 2;
      const cy = H / 2;
      for (const p of pts) {
        p.tw += p.twr * dt;
        if (warp > 0) {
          const dx = p.x - cx;
          const dy = p.y - cy;
          p.x += dx * warp * 2.6 * dt;
          p.y += dy * warp * 2.6 * dt;
          if (p.x < -40 || p.x > W + 40 || p.y < -40 || p.y > H + 40) respawnCenter(p, W, H);
        } else {
          p.x -= p.v * dt;
          if (p.x < -4) { p.x = W + 4; p.y = Math.random() * H; }
        }
      }
      nextShoot -= dt;
      if (!shooter && nextShoot <= 0 && warp === 0) {
        shooter = { x: W * (0.35 + Math.random() * 0.65), y: -20, vx: -(520 + Math.random() * 260), vy: 300 + Math.random() * 160, t: 0, life: 0.9 };
        nextShoot = 9 + Math.random() * 10;
      }
      if (shooter) {
        shooter.t += dt;
        shooter.x += shooter.vx * dt;
        shooter.y += shooter.vy * dt;
        if (shooter.t > shooter.life) shooter = null;
      }
      if (sparks.length) {
        sparks = sparks.filter((s) => (s.t += dt) < s.life);
        for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.96; s.vy *= 0.96; }
      }
    },
    draw(g, W, H) {
      const cx = W / 2;
      const cy = H / 2;
      for (const p of pts) {
        const a = p.a * (0.72 + 0.28 * Math.sin(p.tw));
        if (warp > 0.02) {
          const dx = p.x - cx;
          const dy = p.y - cy;
          const len = warp * 0.32;
          g.strokeStyle = p.c;
          g.globalAlpha = Math.min(1, a + warp * 0.4);
          g.lineWidth = p.s;
          g.beginPath();
          g.moveTo(p.x - dx * len, p.y - dy * len);
          g.lineTo(p.x, p.y);
          g.stroke();
        } else {
          g.globalAlpha = a;
          g.fillStyle = p.c;
          g.fillRect(p.x, p.y, p.s, p.s);
          if (p.glow) {
            g.globalAlpha = a * 0.55;
            const s = p.s * 7;
            g.drawImage(p.glow, p.x + p.s / 2 - s / 2, p.y + p.s / 2 - s / 2, s, s);
          }
        }
      }
      if (shooter) {
        const k = 1 - shooter.t / shooter.life;
        const tx = shooter.x - shooter.vx * 0.12;
        const ty = shooter.y - shooter.vy * 0.12;
        const gr = g.createLinearGradient(shooter.x, shooter.y, tx, ty);
        gr.addColorStop(0, `rgba(255,255,255,${0.9 * k})`);
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.globalAlpha = 1;
        g.strokeStyle = gr;
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(shooter.x, shooter.y);
        g.lineTo(tx, ty);
        g.stroke();
      }
      for (const s of sparks) {
        const k = 1 - s.t / s.life;
        g.globalAlpha = k;
        g.strokeStyle = s.c;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(s.x, s.y);
        g.lineTo(s.x - s.vx * 0.06, s.y - s.vy * 0.06);
        g.stroke();
      }
      g.globalAlpha = 1;
    },
    burst(x, y) {
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * TAU;
        const v = 220 + Math.random() * 260;
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.45 + Math.random() * 0.3, c: Math.random() < 0.5 ? '#FFE81F' : '#7FC4FF' });
      }
    },
    celebrate() {
      warpClock = 0; // jump to lightspeed
    },
  };
}

// ---------------------------------------------------------------- Neon glow orbs
function orbs() {
  const cols = [[200, 245, 90], [160, 143, 255], [255, 107, 139], [77, 227, 208]];
  let t = 0;
  let flare = 0;
  let rings = [];
  let blobs = [];
  return {
    build(W, H) {
      const r = rng(5);
      blobs = cols.map((c, i) => ({ c, ax: span(r, 0.05, 0.11), ay: span(r, 0.04, 0.09), px: r() * TAU, py: r() * TAU, rad: Math.max(W, H) * span(r, 0.32, 0.46), a: i === 0 ? 0.13 : 0.11 }));
    },
    step(dt) {
      t += dt;
      flare = Math.max(0, flare - dt * 0.7);
      if (rings.length) rings = rings.filter((r) => (r.t += dt) < r.life);
    },
    draw(g, W, H) {
      for (const b of blobs) {
        const x = W * (0.5 + 0.42 * Math.sin(t * b.ax * TAU * 0.25 + b.px));
        const y = H * (0.5 + 0.42 * Math.sin(t * b.ay * TAU * 0.25 + b.py));
        const a = b.a * (1 + flare * 1.2);
        const gr = g.createRadialGradient(x, y, 0, x, y, b.rad);
        gr.addColorStop(0, `rgba(${b.c.join(',')},${a})`);
        gr.addColorStop(1, `rgba(${b.c.join(',')},0)`);
        g.fillStyle = gr;
        g.fillRect(x - b.rad, y - b.rad, b.rad * 2, b.rad * 2);
      }
      for (const r of rings) {
        if (r.t < 0) continue;
        const k = r.t / r.life;
        g.globalAlpha = (1 - k) * 0.9;
        g.strokeStyle = r.c;
        g.lineWidth = 3 * (1 - k) + 1;
        g.shadowColor = r.c;
        g.shadowBlur = 14;
        g.beginPath();
        g.arc(r.x, r.y, 12 + (1 - (1 - k) ** 3) * r.max, 0, TAU);
        g.stroke();
      }
      g.shadowBlur = 0;
      g.globalAlpha = 1;
    },
    burst(x, y) {
      rings.push({ x, y, t: 0, life: 0.7, max: 130, c: '#C8F55A' });
    },
    celebrate(W, H) {
      flare = 1;
      ['#C8F55A', '#A08FFF', '#FF6B8B'].forEach((c, i) => rings.push({ x: W / 2, y: H * 0.32, t: -i * 0.18, life: 1.1, max: Math.max(W, H) * 0.5, c }));
    },
  };
}

// ---------------------------------------------------------------- Pixel sky
function pixels() {
  const U = 3; // one "pixel" on screen
  let stars = [];
  let clouds = [];
  let coins = [];
  let comet = null;
  let nextComet = 6;
  let t = 0;
  const CLOUD = ['..XXXX....', '.XXXXXXX..', 'XXXXXXXXXX', '.XXXXXXXX.'];
  return {
    build(W, H) {
      const r = rng(21);
      const k = areaK(W, H);
      stars = Array.from({ length: Math.round(90 * k) }, () => ({ x: Math.floor((r() * W) / U) * U, y: Math.floor((r() * H) / U) * U, s: r() < 0.18 ? 2 : 1, c: r() < 0.15 ? '#F7C948' : r() < 0.4 ? '#B9BEE3' : '#FFFFFF', p: r() * 6, f: span(r, 0.4, 1.4) }));
      clouds = Array.from({ length: 4 }, (_, i) => ({ x: r() * W, y: H * (0.12 + i * 0.22) + r() * 40, v: span(r, 6, 12), z: Math.round(span(r, 3, 6)) }));
    },
    step(dt, W, H) {
      t += dt;
      for (const c of clouds) {
        c.x += c.v * dt;
        if (c.x > W + 10 * U * c.z) c.x = -10 * U * c.z;
      }
      nextComet -= dt;
      if (!comet && nextComet <= 0) { comet = { x: W + 20, y: H * (0.08 + Math.random() * 0.3), v: 240 + Math.random() * 120 }; nextComet = 10 + Math.random() * 10; }
      if (comet) { comet.x -= comet.v * dt; comet.y += comet.v * 0.25 * dt; if (comet.x < -60) comet = null; }
      if (coins.length) {
        coins = coins.filter((c) => (c.t += dt) < c.life);
        for (const c of coins) { if (c.t < 0) continue; c.vy += 900 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.spin += 9 * dt; }
      }
    },
    draw(g) {
      for (const c of clouds) {
        g.fillStyle = 'rgba(185,190,227,0.07)';
        const px = U * c.z;
        CLOUD.forEach((row, ry) => {
          for (let rx = 0; rx < row.length; rx++) if (row[rx] === 'X') g.fillRect(Math.round(c.x + rx * px), Math.round(c.y + ry * px), px, px);
        });
      }
      for (const s of stars) {
        // Blink in hard steps like an old sprite, not a smooth fade.
        const on = Math.sin(t * s.f * 3 + s.p) > -0.55;
        g.globalAlpha = on ? 0.85 : 0.25;
        g.fillStyle = s.c;
        g.fillRect(s.x, s.y, U * s.s, U * s.s);
        if (s.s === 2 && on) {
          g.globalAlpha = 0.35;
          g.fillRect(s.x - U, s.y + U / 2, U * 4, U);
          g.fillRect(s.x + U / 2, s.y - U, U, U * 4);
        }
      }
      g.globalAlpha = 1;
      if (comet) {
        const x = Math.round(comet.x / U) * U;
        const y = Math.round(comet.y / U) * U;
        ['#FFFFFF', '#F7C948', '#F28C38', '#8C5BD8'].forEach((c, i) => { g.fillStyle = c; g.globalAlpha = 1 - i * 0.22; g.fillRect(x + i * U * 2, y - i * U * 0.5, U * 2, U * 2); });
        g.globalAlpha = 1;
      }
      for (const c of coins) {
        if (c.t < 0) continue;
        const w = Math.max(U, Math.abs(Math.cos(c.spin)) * U * 5);
        const x = Math.round((c.x - w / 2) / U) * U;
        const y = Math.round(c.y / U) * U;
        g.globalAlpha = Math.min(1, (c.life - c.t) * 3);
        g.fillStyle = '#C99A1E';
        g.fillRect(x, y, w, U * 6);
        g.fillStyle = '#F7C948';
        g.fillRect(x + (w > U * 2 ? U : 0), y + U, Math.max(U, w - (w > U * 2 ? U * 2 : 0)), U * 4);
      }
      g.globalAlpha = 1;
    },
    burst(x, y) {
      for (let i = 0; i < 6; i++) coins.push({ x: x + (Math.random() - 0.5) * 60, y, vx: (Math.random() - 0.5) * 220, vy: -420 - Math.random() * 220, spin: Math.random() * 6, t: 0, life: 1.1 });
    },
    celebrate(W, H) {
      for (let i = 0; i < 34; i++) coins.push({ x: W / 2 + (Math.random() - 0.5) * 120, y: H * 0.55, vx: (Math.random() - 0.5) * 520, vy: -560 - Math.random() * 420, spin: Math.random() * 6, t: -Math.random() * 0.4, life: 1.8 });
    },
  };
}

// ---------------------------------------------------------------- Gold dust
function dust() {
  const sprite = glowSprite('rgba(226,197,140,1)', 40);
  let motes = [];
  let sparkles = [];
  let rnd = rng(31);
  const star = (g, x, y, r) => {
    g.beginPath();
    g.moveTo(x, y - r);
    g.quadraticCurveTo(x, y, x + r, y);
    g.quadraticCurveTo(x, y, x, y + r);
    g.quadraticCurveTo(x, y, x - r, y);
    g.quadraticCurveTo(x, y, x, y - r);
    g.fill();
  };
  return {
    build(W, H) {
      rnd = rng(31);
      motes = Array.from({ length: Math.round(48 * areaK(W, H)) }, () => ({ x: rnd() * W, y: rnd() * H, s: span(rnd, 0.6, 1.9), vy: -span(rnd, 5, 15), sw: span(rnd, 6, 18), p: rnd() * TAU, a: span(rnd, 0.18, 0.6), tw: rnd() * TAU, glow: rnd() < 0.22 }));
    },
    step(dt, W, H) {
      for (const m of motes) {
        m.p += dt * 0.6;
        m.tw += dt * 1.4;
        m.y += m.vy * dt;
        m.x += Math.sin(m.p) * m.sw * dt;
        if (m.y < -10) { m.y = H + 10; m.x = rnd() * W; }
      }
      if (sparkles.length) {
        sparkles = sparkles.filter((s) => (s.t += dt) < s.life);
        for (const s of sparkles) { s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.97; s.vy = s.vy * 0.97 + 40 * dt; }
      }
    },
    draw(g) {
      g.fillStyle = '#E2C58C';
      for (const m of motes) {
        const a = m.a * (0.6 + 0.4 * Math.sin(m.tw));
        g.globalAlpha = a;
        g.beginPath();
        g.arc(m.x, m.y, m.s, 0, TAU);
        g.fill();
        if (m.glow) {
          g.globalAlpha = a * 0.5;
          g.drawImage(sprite, m.x - 9, m.y - 9, 18, 18);
        }
      }
      for (const s of sparkles) {
        const k = s.t / s.life;
        if (k < 0) continue;
        g.globalAlpha = Math.sin(Math.min(1, k) * Math.PI);
        g.fillStyle = s.c;
        star(g, s.x, s.y, s.r * (0.6 + 0.4 * Math.sin(k * Math.PI)));
      }
      g.globalAlpha = 1;
    },
    burst(x, y) {
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * TAU;
        const v = 60 + Math.random() * 160;
        sparkles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, r: 4 + Math.random() * 5, t: 0, life: 0.8 + Math.random() * 0.4, c: Math.random() < 0.6 ? '#E2C58C' : '#FFF1CF' });
      }
    },
    celebrate(W, H) {
      for (let i = 0; i < 44; i++) sparkles.push({ x: Math.random() * W, y: Math.random() * H * 0.6, vx: (Math.random() - 0.5) * 30, vy: 10 + Math.random() * 30, r: 4 + Math.random() * 8, t: -Math.random() * 1.2, life: 1.4 + Math.random() * 0.8, c: Math.random() < 0.6 ? '#E2C58C' : '#FFF1CF' });
    },
  };
}

const SCENES = { petals, stars, orbs, pixels, dust };

// ---------------------------------------------------------------- engine
let cv = null;
let g = null;
let scene = null;
let raf = 0;
let last = 0;
let W = 0;
let H = 0;
let dpr = 1;

const still = () => reducedMotion();

function render() {
  if (!scene || !g) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  scene.draw(g, W, H);
}

function resize() {
  if (!cv || !scene) return;
  W = window.innerWidth;
  H = window.innerHeight;
  dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(W * dpr);
  cv.height = Math.round(H * dpr);
  scene.build(W, H);
  render();
}

function loop(t) {
  raf = requestAnimationFrame(loop);
  if (document.hidden || still()) {
    last = 0;
    return;
  }
  const dt = last ? Math.min((t - last) / 1000, 1 / 30) : 0;
  last = t;
  scene.step(dt, W, H);
  render();
}

function ensureCanvas() {
  if (cv) return;
  cv = document.createElement('canvas');
  cv.className = 'fx-layer';
  cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(cv);
  g = cv.getContext('2d');
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { last = 0; });
  window.addEventListener('lexio:fx', (e) => {
    if (e.detail?.kind === 'correct') fxBurst();
  });
}

/** Start (or switch) the ambient layer for a design. */
export function startFx(design, scheme) {
  const kind = store.state.settings.ambient === false ? null : design.fx;
  const key = kind ? `${kind}:${scheme}` : null;
  if (scene && scene.key === key) {
    render();
    return;
  }
  cancelAnimationFrame(raf);
  raf = 0;
  scene = null;
  if (!kind) {
    if (cv) {
      cv.hidden = true;
      g.clearRect(0, 0, cv.width, cv.height);
    }
    return;
  }
  ensureCanvas();
  cv.hidden = false;
  scene = SCENES[kind]({ dark: scheme === 'dark' });
  scene.key = key;
  resize();
  last = 0;
  raf = requestAnimationFrame(loop);
}

/** Small burst where the answer feedback appears. */
export function fxBurst(x = W / 2, y = H - 150) {
  if (!scene?.burst || still()) return;
  scene.burst(x, y, W, H);
}

/** Lesson-end celebration. Returns true when the design replaces the default confetti. */
export function fxCelebrate() {
  if (!scene?.celebrate || still()) return false;
  scene.celebrate(W, H);
  return true;
}
