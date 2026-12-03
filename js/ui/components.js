// Reusable UI building blocks.
import { h } from './dom.js';
import { icon } from './icons.js';
import { speak } from '../core/speech.js';
import { reducedMotion } from '../core/util.js';
import { STAGES } from '../core/srs.js';
import { fxCelebrate } from './fx.js';

export function button(label, { variant = 'primary', icon: ic, onClick, block = false, size = '', disabled = false, type = 'button', cls = '', aria } = {}) {
  return h(
    'button',
    {
      type,
      class: `btn btn-${variant} ${block ? 'btn-block' : ''} ${size ? `btn-${size}` : ''} ${cls}`.trim(),
      onClick,
      disabled,
      'aria-label': aria,
    },
    ic ? icon(ic, { size: size === 'sm' ? 18 : 20, fill: true }) : null,
    label ? h('span', null, label) : null,
  );
}

export function iconButton(name, { label, onClick, cls = '', size = 22 } = {}) {
  return h('button', { type: 'button', class: `icon-btn ${cls}`, 'aria-label': label, title: label, onClick }, icon(name, { size }));
}

export function speakerButton(text, { label = 'Vorlesen', slow = false, cls = '', size = 22 } = {}) {
  const b = h('button', {
    type: 'button',
    class: `speaker-btn ${slow ? 'is-slow' : ''} ${cls}`,
    'aria-label': slow ? `${label} (langsam)` : label,
    title: slow ? 'Langsam vorlesen' : label,
    onClick: (e) => {
      e.stopPropagation();
      b.classList.add('is-playing');
      speak(text, { slow }).then(() => b.classList.remove('is-playing'));
    },
  }, icon(slow ? 'slow' : 'speaker', { size }));
  return b;
}

export function progressBar(value, { color = 'accent', label, cls = '' } = {}) {
  const v = Math.max(0, Math.min(1, value || 0));
  return h(
    'div',
    { class: `progress progress-${color} ${cls}`, role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(v * 100)), 'aria-label': label },
    h('div', { class: 'progress-fill', style: { width: `${v * 100}%` } }),
  );
}

export function ring(value, { size = 56, stroke = 6, color = 'accent', content = null, label } = {}) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value || 0));
  const svg = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--fill-2)" stroke-width="${stroke}"/>
    <circle class="ring-val" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--${color})" stroke-width="${stroke}"
      stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - v)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
  return h('div', { class: 'ring', style: { width: `${size}px`, height: `${size}px` }, role: 'img', 'aria-label': label }, h('div', { class: 'ring-svg', html: svg }), content ? h('div', { class: 'ring-content' }, content) : null);
}

export function levelChip(level, { small = false } = {}) {
  return h('span', { class: `lvl-chip lvl-${String(level).toLowerCase()} ${small ? 'is-small' : ''}` }, level);
}

export function stageMeter(idx) {
  const bars = [];
  for (let i = 1; i <= 4; i++) bars.push(h('i', { class: i <= idx ? 'on' : '' }));
  return h('span', { class: `stage-meter st-${idx}`, title: STAGES[idx].label, 'aria-label': `Lernstand: ${STAGES[idx].label}` }, bars);
}

export function segmented(options, value, onChange, { label, cls = '' } = {}) {
  const wrap = h('div', { class: `segmented ${cls}`, role: 'radiogroup', 'aria-label': label });
  const render = (val) => {
    wrap.replaceChildren(
      ...options.map((o) =>
        h('button', {
          type: 'button',
          role: 'radio',
          'aria-checked': String(o.value === val),
          class: o.value === val ? 'is-on' : '',
          onClick: () => {
            render(o.value);
            onChange(o.value);
          },
        }, o.label),
      ),
    );
  };
  render(value);
  return wrap;
}

export function toggle(checked, onChange, { label, disabled = false } = {}) {
  const input = h('input', { type: 'checkbox', class: 'switch', role: 'switch', checked: !!checked, disabled, 'aria-label': label });
  input.addEventListener('change', () => onChange(input.checked));
  return input;
}

export function emptyState({ icon: ic = 'sparkle', title, text, action }) {
  return h('div', { class: 'empty' }, h('div', { class: 'empty-icon' }, icon(ic, { size: 30 })), h('h3', null, title), text ? h('p', null, text) : null, action || null);
}

export function card(children, { cls = '', onClick, tag = 'section' } = {}) {
  return h(tag, { class: `card ${cls}`, onClick }, children);
}

// ---------- Toast ----------
let toastHost = null;
export function toast(message, { icon: ic = 'check', tone = 'default', duration = 2600 } = {}) {
  if (!toastHost) {
    toastHost = h('div', { class: 'toast-host', 'aria-live': 'polite' });
    document.body.append(toastHost);
  }
  const t = h('div', { class: `toast tone-${tone}` }, icon(ic, { size: 20, fill: true }), h('span', null, message));
  toastHost.append(t);
  requestAnimationFrame(() => t.classList.add('is-in'));
  setTimeout(() => {
    t.classList.remove('is-in');
    setTimeout(() => t.remove(), 300);
  }, duration);
}

// ---------- Dialog (in-page, replaces confirm/alert) ----------
export function dialog({ title, message, actions = [{ label: 'OK', value: true, variant: 'primary' }], icon: ic }) {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement;
    const close = (val) => {
      root.classList.remove('is-open');
      document.removeEventListener('keydown', onKey, true);
      setTimeout(() => root.remove(), 220);
      prevFocus?.focus?.();
      resolve(val);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close(actions.find((a) => a.cancel)?.value ?? null);
      }
    };
    const box = h(
      'div',
      { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'dlg-title' },
      ic ? h('div', { class: 'dialog-icon' }, icon(ic, { size: 28, fill: true })) : null,
      h('h2', { id: 'dlg-title' }, title),
      message ? h('p', null, message) : null,
      h('div', { class: `dialog-actions ${actions.length > 2 ? 'is-stacked' : ''}` }, actions.map((a) => button(a.label, { variant: a.variant || 'secondary', onClick: () => close(a.value), block: true }))),
    );
    const root = h('div', { class: 'dialog-backdrop', onClick: (e) => e.target === root && close(actions.find((a) => a.cancel)?.value ?? null) }, box);
    document.body.append(root);
    document.addEventListener('keydown', onKey, true);
    requestAnimationFrame(() => {
      root.classList.add('is-open');
      box.querySelector('.btn-primary, .btn-danger, .btn')?.focus();
    });
  });
}

// ---------- Sheet (bottom sheet on phones, centred panel on larger screens) ----------
export function openSheet({ title, content, onClose, wide = false }) {
  const prevFocus = document.activeElement;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    root.classList.remove('is-open');
    panel.style.transform = '';
    document.removeEventListener('keydown', onKey, true);
    setTimeout(() => root.remove(), 320);
    prevFocus?.focus?.();
    onClose?.();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  };
  const grabber = h('div', { class: 'sheet-grabber', 'aria-hidden': 'true' });
  const head = h('div', { class: 'sheet-head' }, grabber, h('h2', { class: 'sheet-title' }, title || ''), iconButton('x', { label: 'Schließen', onClick: close, cls: 'sheet-close' }));
  const body = h('div', { class: 'sheet-body' }, content);
  const panel = h('div', { class: `sheet ${wide ? 'is-wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'Details' }, head, body);
  const root = h('div', { class: 'sheet-backdrop', onClick: (e) => e.target === root && close() }, panel);
  document.body.append(root);
  document.addEventListener('keydown', onKey, true);
  requestAnimationFrame(() => {
    root.classList.add('is-open');
    head.querySelector('.sheet-close')?.focus({ preventScroll: true });
  });

  // Drag to dismiss: follows the finger 1:1, projects momentum on release.
  let startY = 0;
  let dy = 0;
  let samples = [];
  let dragging = false;
  head.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || window.innerWidth >= 768) return;
    dragging = true;
    startY = e.clientY;
    dy = 0;
    samples = [{ y: e.clientY, t: performance.now() }];
    head.setPointerCapture(e.pointerId);
    panel.classList.add('is-dragging');
  });
  head.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const raw = e.clientY - startY;
    dy = raw > 0 ? raw : -Math.sqrt(-raw) * 2; // rubber-band upwards
    panel.style.transform = `translateY(${dy}px)`;
    samples.push({ y: e.clientY, t: performance.now() });
    if (samples.length > 5) samples.shift();
  });
  const end = () => {
    if (!dragging) return;
    dragging = false;
    panel.classList.remove('is-dragging');
    const a = samples[0];
    const b = samples[samples.length - 1];
    const v = b && a && b.t > a.t ? ((b.y - a.y) / (b.t - a.t)) * 1000 : 0; // px/s
    const projected = dy + ((v / 1000) * 0.998) / (1 - 0.998);
    if (projected > panel.offsetHeight * 0.45 || v > 900) close();
    else panel.style.transform = '';
  };
  head.addEventListener('pointerup', end);
  head.addEventListener('pointercancel', end);

  return { close, body, panel };
}

// ---------- Confetti ----------
export function confetti({ count = 140, duration = 2400 } = {}) {
  if (reducedMotion()) return;
  // Designs with an ambient layer celebrate in their own style (petals, warp jump, coins …).
  if (fxCelebrate()) return;
  const canvas = h('canvas', { class: 'confetti', 'aria-hidden': 'true' });
  document.body.append(canvas);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = (canvas.width = innerWidth * dpr);
  const H = (canvas.height = innerHeight * dpr);
  const ctx = canvas.getContext('2d');
  const styles = getComputedStyle(document.documentElement);
  const colors = ['--green', '--blue', '--indigo', '--orange', '--yellow', '--pink'].map((v) => styles.getPropertyValue(v).trim() || '#5856d6');
  const parts = Array.from({ length: count }, () => ({
    x: W / 2 + (Math.random() - 0.5) * W * 0.3,
    y: H * 0.35,
    vx: (Math.random() - 0.5) * 22 * dpr,
    vy: (-Math.random() * 20 - 8) * dpr,
    s: (Math.random() * 6 + 5) * dpr,
    r: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3,
    c: colors[Math.floor(Math.random() * colors.length)],
  }));
  const start = performance.now();
  const frame = (now) => {
    const t = now - start;
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - duration * 0.6) / (duration * 0.4));
    for (const p of parts) {
      p.vy += 0.55 * dpr;
      p.vx *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.r += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    }
    if (t < duration) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}

/** Animate a number counting up inside an element. */
export function countUp(el, to, { from = 0, duration = 900, suffix = '' } = {}) {
  if (reducedMotion()) {
    el.textContent = `${to}${suffix}`;
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - k, 3);
    el.textContent = `${Math.round(from + (to - from) * eased)}${suffix}`;
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
