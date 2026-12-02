// Generates MP3 pronunciations for all vocabulary with an ElevenLabs voice.
// The API key stays on your computer: it is read from an environment variable
// and never written into the app or the repository.
//
//   $env:ELEVENLABS_API_KEY = "…"          (PowerShell, nur für diese Sitzung)
//   node tools/generate-audio.mjs --dry-run   Zeichen/Kosten schätzen
//   node tools/generate-audio.mjs             nur Wörter (empfohlen)
//   node tools/generate-audio.mjs --sentences Wörter + Beispielsätze
//
// Optional: ELEVENLABS_VOICE_ID (Standard: "George", britisch), ELEVENLABS_MODEL.
// Bereits erzeugte Dateien werden übersprungen – das Skript kann jederzeit fortgesetzt werden.
import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'audio');
const KEY = process.env.ELEVENLABS_API_KEY;
const VOICE = process.env.ELEVENLABS_VOICE_ID || 'JBFqnCBsd6RMkjVDRZzb'; // George – British, warm
const MODEL = process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2';
const args = new Set(process.argv.slice(2));
const withSentences = args.has('--sentences');
const dryRun = args.has('--dry-run');

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
export const fileFor = (text) => `${slug(text) || 'x'}-${hash(text)}.mp3`;

// Collect texts exactly as the app speaks them.
const texts = new Map(); // text -> kind
for (const f of readdirSync(join(ROOT, 'data')).filter((x) => x.endsWith('.txt'))) {
  for (const raw of readFileSync(join(ROOT, 'data', f), 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('//') || line.startsWith('!') || line.startsWith('@')) continue;
    const p = line.split('|').map((x) => x.trim());
    if (p[0]) texts.set(p[0], 'w');
    if (withSentences && p[6]) texts.set(p[6].replace(/[[\]]/g, ''), 's');
  }
}

const indexPath = join(OUT, 'index.json');
const index = existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, 'utf8')) : { voice: VOICE, model: MODEL, items: {} };
const todo = [...texts].filter(([t]) => !index.items[t] || !existsSync(join(OUT, index.items[t])));
const chars = todo.reduce((n, [t]) => n + t.length, 0);

console.log(`Texte gesamt: ${texts.size}, noch zu erzeugen: ${todo.length} (${chars.toLocaleString('de-DE')} Zeichen)`);
console.log(`Stimme: ${VOICE} · Modell: ${MODEL}`);
if (dryRun) process.exit(0);
if (!KEY) {
  console.error('\nKein API-Schlüssel gefunden. Setze ihn in PowerShell mit:\n  $env:ELEVENLABS_API_KEY = "dein-schlüssel"\n');
  process.exit(1);
}
mkdirSync(join(OUT, 'w'), { recursive: true });
mkdirSync(join(OUT, 's'), { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let done = 0;
let saveTimer = 0;
const save = () => writeFileSync(indexPath, JSON.stringify(index));

async function synth(text, kind) {
  const rel = `${kind}/${fileFor(text)}`;
  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_64`, {
      method: 'POST',
      headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
      body: JSON.stringify({ text, model_id: MODEL, voice_settings: { stability: 0.55, similarity_boost: 0.75 } }),
    });
    if (res.ok) {
      writeFileSync(join(OUT, rel), Buffer.from(await res.arrayBuffer()));
      index.items[text] = rel;
      if (++saveTimer % 25 === 0) save();
      return;
    }
    const body = await res.text();
    if (res.status === 401) throw new Error(`Schlüssel ungültig (401): ${body.slice(0, 200)}`);
    if (res.status === 402 || /quota|credits/i.test(body)) throw new Error(`Guthaben aufgebraucht: ${body.slice(0, 200)}`);
    if (res.status === 429 || res.status >= 500) {
      await sleep(1500 * attempt);
      continue;
    }
    throw new Error(`Fehler ${res.status} bei „${text}“: ${body.slice(0, 200)}`);
  }
  throw new Error(`Aufgegeben nach mehreren Versuchen: „${text}“`);
}

const queue = todo.slice();
async function worker() {
  while (queue.length) {
    const [text, kind] = queue.shift();
    await synth(text, kind);
    done += 1;
    if (done % 50 === 0 || !queue.length) process.stdout.write(`\r${done}/${todo.length} erzeugt`);
  }
}
try {
  await Promise.all([worker(), worker(), worker()]);
  console.log('\nFertig.');
} catch (err) {
  console.error(`\n${err.message}\nBisher erzeugte Dateien sind gespeichert – das Skript kann später fortgesetzt werden.`);
  process.exitCode = 1;
} finally {
  save();
}
