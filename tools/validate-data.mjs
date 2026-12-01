// Quality check for data/*.txt — run: node tools/validate-data.mjs
// Reports malformed lines, duplicates, cloze targets that don't match the headword,
// and fields that would break answer checking.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const files = readdirSync(dir).filter((f) => f.endsWith('.txt')).sort();
const POS = new Set(['n', 'v', 'adj', 'adv', 'pv', 'phr', 'exp', 'prep', 'conj']);
const seen = new Map();
const issues = [];
const perLevel = {};
const perTopic = [];
let total = 0;

const stem = (s) => s.toLowerCase().replace(/-/g, ' ').replace(/[^a-z ]/g, '').split(' ').filter((w) => !['to', 'sb', 'sth', 'someone', 'someones', 'something', "one's", 'ones', 'a', 'the', 'your', 'my', 'be'].includes(w));

for (const f of files) {
  let level = null;
  let topic = null;
  readFileSync(join(dir, f), 'utf8').split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    const at = `${f}:${i + 1}`;
    if (!line || line.startsWith('//')) return;
    if (line.startsWith('!level')) { level = line.split(/\s+/)[1]; return; }
    if (line.startsWith('@')) {
      topic = { name: line.split('|')[0].slice(1).trim(), level, n: 0, file: f };
      perTopic.push(topic);
      return;
    }
    const p = line.split('|');
    if (p.length !== 9) issues.push(`${at} – ${p.length} Felder statt 9: ${line.slice(0, 50)}`);
    const [en, pos, ipa, de, alt, def, ex] = p.map((s) => (s || '').trim());
    if (!POS.has(pos)) issues.push(`${at} – unbekannte Wortart "${pos}" (${en})`);
    if (!de) issues.push(`${at} – keine Übersetzung (${en})`);
    if (/,\s/.test(de)) issues.push(`${at} – Komma in Hauptübersetzung (${en}: ${de})`);
    if (!def) issues.push(`${at} – keine Definition (${en})`);
    if (!ex) issues.push(`${at} – kein Beispielsatz (${en})`);
    const m = ex.match(/\[([^\]]+)\]/);
    if (!m) issues.push(`${at} – Beispiel ohne [Ziel] (${en})`);
    else {
      const target = m[1].toLowerCase().replace(/-/g, ' ');
      const parts = stem(en);
      const test = pos === 'pv' ? 'some' : 'every';
      const ok = parts[test]((w) => target.includes(w.slice(0, Math.max(3, Math.min(w.length - 2, 5)))));
      if (!ok) issues.push(`${at} – Ziel "[${m[1]}]" passt nicht zu "${en}"`);
    }
    if ((ex.match(/\[/g) || []).length > 1) issues.push(`${at} – mehrere [ ] im Beispiel (${en})`);
    const key = en.toLowerCase();
    if (seen.has(key)) issues.push(`${at} – Duplikat von ${seen.get(key)}: ${en}`);
    else seen.set(key, at);
    if (alt && alt.split(';').some((a) => a.trim() === de)) issues.push(`${at} – Alternative = Hauptübersetzung (${en})`);
    total += 1;
    perLevel[level] = (perLevel[level] || 0) + 1;
    if (topic) topic.n += 1;
  });
}

console.log(`Einträge gesamt: ${total}`);
console.log('Pro Niveau:', perLevel);
for (const t of perTopic) console.log(`  ${t.level} ${t.name.padEnd(18)} ${String(t.n).padStart(3)}  (${t.file})`);
if (issues.length) {
  console.log(`\n${issues.length} Hinweise:`);
  for (const s of issues) console.log(' -', s);
  process.exitCode = 1;
} else console.log('\nKeine Probleme gefunden.');
