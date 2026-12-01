// Answer checking: normalisation, accepted variants, typo tolerance.

const DE_ARTICLES = /^(der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines) /;
const DE_PLACEHOLDERS = /\b(jdn|jdm|jds|etw|jemanden|jemandem|jemandes|etwas|sich)\b/g;

function base(s) {
  return String(s ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '');
}

/** Canonical English form. British and American spellings compare equal. */
export function canonEn(s) {
  let t = base(s)
    .replace(/'/g, '')
    .replace(/\b(somebody|someone|sb)(s?)\b/g, 'sb$2')
    .replace(/\b(something|sth)(s?)\b/g, 'sth$2')
    .replace(/\b(ones|your|his|her|their|my|our)\b/g, 'ones')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^to /, '');
  t = t
    .replace(/is(e|ed|es|ing|ation|ations)\b/g, 'iz$1')
    .replace(/ys(e|ed|es|ing)\b/g, 'yz$1')
    .replace(/our(s|ed|ing|ful|ite|able)?\b/g, 'or$1')
    .replace(/tre(s)?\b/g, 'ter$1')
    .replace(/ll(ed|ing|er|ers)\b/g, 'l$1')
    .replace(/ogue(s)?\b/g, 'og$1')
    .replace(/ence\b/g, 'ense');
  return t;
}

/** Canonical German form: no articles, umlauts folded, placeholders unified. */
export function canonDe(s) {
  return base(s)
    .replace(/\bjdn\.?/g, 'jdn')
    .replace(/\bjdm\.?/g, 'jdm')
    .replace(/\bjds\.?/g, 'jds')
    .replace(/\betw\.?/g, 'etw')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(DE_ARTICLES, '');
}

const compact = (s) => s.replace(/ /g, '');

/** Expand "(sich) beschweren / klagen" into all accepted surface variants. */
export function variants(str, lang) {
  const out = new Set();
  const parts = String(str).split(/\s*[;/]\s*|,\s+/).filter(Boolean);
  for (const part of parts) {
    const withParens = part.replace(/[()]/g, '');
    const withoutParens = part.replace(/\([^)]*\)/g, ' ');
    for (const v of [withParens, withoutParens]) {
      const c = lang === 'de' ? canonDe(v) : canonEn(v);
      if (c) out.add(c);
      if (lang === 'de') {
        const stripped = c.replace(DE_PLACEHOLDERS, ' ').replace(/\s+/g, ' ').trim();
        if (stripped) out.add(stripped);
      } else {
        const stripped = c.replace(/\b(sb|sth|ones)\b/g, ' ').replace(/\s+/g, ' ').trim();
        if (stripped && stripped.includes(' ')) out.add(stripped);
      }
    }
  }
  return [...out];
}

/** Optimal-string-alignment distance (Levenshtein + adjacent transpositions). */
export function editDistance(a, b) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev2 = null;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prev2[j - 2] + 1);
      }
      cur.push(v);
    }
    prev2 = prev;
    prev = cur;
  }
  return prev[n];
}

function allowedTypos(len, tolerance) {
  if (tolerance === 'strict') return len < 6 ? 0 : len < 12 ? 1 : 2;
  if (tolerance === 'lenient') return len < 3 ? 0 : len < 6 ? 1 : len < 10 ? 2 : 3;
  return len < 4 ? 0 : len < 8 ? 1 : len < 14 ? 2 : 3;
}

/**
 * Compare user input against accepted answers.
 * @param {string} input
 * @param {string[]} accepted  raw answer strings (may contain "(sich)", "/" etc.)
 * @param {{lang:'en'|'de', tolerance?:string, isOtherWord?:(canon:string)=>boolean}} opts
 * @returns {{ok:boolean, typo:boolean, exact:boolean, matched:string|null}}
 */
export function checkAnswer(input, accepted, { lang, tolerance = 'normal', isOtherWord } = {}) {
  const canon = lang === 'de' ? canonDe(input) : canonEn(input);
  const given = compact(canon);
  if (!given) return { ok: false, typo: false, exact: false, matched: null };

  let best = null;
  for (const raw of accepted) {
    for (const v of variants(raw, lang)) {
      if (compact(v) === given) return { ok: true, typo: false, exact: true, matched: raw };
      const d = editDistance(given, compact(v));
      if (!best || d < best.d) best = { d, raw, v };
    }
  }
  if (best && best.d <= allowedTypos(compact(best.v).length, tolerance)) {
    // A different real word is a mix-up, not a typo (e.g. "affect" vs "effect").
    if (isOtherWord && isOtherWord(canon)) return { ok: false, typo: false, exact: false, matched: null };
    return { ok: true, typo: true, exact: false, matched: best.raw };
  }
  return { ok: false, typo: false, exact: false, matched: null };
}

export function sameAnswer(a, b, lang) {
  const f = lang === 'de' ? canonDe : canonEn;
  return compact(f(a)) === compact(f(b));
}
