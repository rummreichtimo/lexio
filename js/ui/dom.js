// Tiny hyperscript helper: h('button', { class: 'btn', onClick }, 'Text')

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') {
        for (const [prop, val] of Object.entries(v)) {
          if (prop.startsWith('--')) el.style.setProperty(prop, val);
          else el.style[prop] = val;
        }
      }
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else if (v === true) {
        if (k in el) el[k] = true;
        else el.setAttribute(k, '');
      } else if (typeof v !== 'string' && k in el) el[k] = v;
      else el.setAttribute(k, v);
    }
  }
  append(el, children);
  return el;
}

export function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false || c === true) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const frag = (...children) => append(document.createDocumentFragment(), children);

export function clear(el) {
  el.replaceChildren();
  return el;
}

/** Wrap occurrences of `target` inside `text` with <mark>. */
export function highlight(text, target, cls = 'hl') {
  if (!target) return document.createTextNode(text);
  const i = text.toLowerCase().indexOf(target.toLowerCase());
  if (i < 0) return document.createTextNode(text);
  return frag(text.slice(0, i), h('mark', { class: cls }, text.slice(i, i + target.length)), text.slice(i + target.length));
}
