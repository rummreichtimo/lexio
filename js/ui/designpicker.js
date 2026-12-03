// Grid of design cards. Each preview is a scoped mini screen that uses the
// design's real tokens (.dp-scope[data-design]) and its own typefaces.
import { h } from './dom.js';
import { icon } from './icons.js';
import { store } from '../core/store.js';
import { DESIGNS, previewFontHref } from './designs.js';
import { applyTheme } from './theme.js';
import { playSound, haptic } from '../core/feedback.js';

let fontsRequested = false;
function loadPreviewFonts() {
  if (fontsRequested) return;
  fontsRequested = true;
  DESIGNS.forEach((d) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = previewFontHref(d);
    document.head.append(link);
  });
}

function preview(d) {
  return h(
    'span',
    { class: 'dp-scope dp-preview', dataset: { design: d.id }, 'aria-hidden': 'true' },
    h('span', { class: 'dp-motif' }),
    h('span', { class: 'dp-top' }, h('span', { class: 'dp-aa' }, 'Aa'), h('span', { class: 'dp-dots' }, h('i', { class: 'c1' }), h('i', { class: 'c2' }), h('i', { class: 'c3' }), h('i', { class: 'c4' }))),
    h('span', { class: 'dp-card' }, h('i'), h('i')),
    h('span', { class: 'dp-btn' }, 'Weiter'),
  );
}

/**
 * @param {object} [opts]
 * @param {() => void} [opts.onChange] called after a new design is applied
 */
export function designPicker({ onChange } = {}) {
  loadPreviewFonts();
  const grid = h('div', { class: 'dp-grid', role: 'radiogroup', 'aria-label': 'Design auswählen' });

  const pick = (id) => {
    const s = store.state.settings;
    if (s.design === id) return;
    s.design = id;
    store.save();
    applyTheme({ animate: true });
    playSound('tap');
    haptic('light');
    render();
    onChange?.(id);
  };

  function render() {
    const current = store.state.settings.design;
    grid.replaceChildren(
      ...DESIGNS.map((d) => {
        const on = d.id === current;
        return h(
          'button',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': String(on),
            class: `dp-item ${on ? 'is-on' : ''}`,
            onClick: () => pick(d.id),
          },
          preview(d),
          h('span', { class: 'dp-meta' },
            h('strong', null, d.name, on ? icon('check', { size: 16, cls: 'dp-check' }) : null),
            h('small', null, d.tagline),
          ),
        );
      }),
    );
  }
  render();
  return grid;
}
