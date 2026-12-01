import { mountChoice } from './choice.js';
import { mountTyping } from './typing.js';
import { mountMatch } from './match.js';
import { mountIntro } from './intro.js';
import { mountSpeak } from './speak.js';
import { getWord, conflicts } from '../core/vocab.js';

const REGISTRY = {
  intro: mountIntro,
  match: mountMatch,
  def_match: mountMatch,
  speak: mountSpeak,
  type_de_en: mountTyping,
  type_en_de: mountTyping,
  cloze_type: mountTyping,
  listen_type: mountTyping,
};

/** Fall back to a safe type when a word lacks the data an exercise needs. */
function sanitize(item) {
  const w = item.id ? getWord(item.id) : null;
  if (item.id && !w) return null;
  if (w) {
    if ((item.type === 'cloze_mc' || item.type === 'cloze_type') && !w.cloze) return { ...item, type: item.type === 'cloze_type' ? 'type_de_en' : 'mc_de_en' };
    if (item.type === 'def_mc' && !w.def) return { ...item, type: 'mc_en_de' };
    if (item.type === 'synonym' && !w.syn.length) return { ...item, type: 'mc_en_de' };
    if (item.type === 'antonym' && !w.ant.length) return { ...item, type: 'mc_en_de' };
  }
  if (item.ids) {
    // Drop words that share a meaning with another word in the round — both pairings would be "right".
    const words = [];
    for (const id of item.ids) {
      const w = getWord(id);
      if (w && (item.type !== 'match' || !words.some((x) => conflicts(x, w)))) words.push(w);
    }
    if (words.length < 3) return null;
    return { ...item, ids: words.map((x) => x.id) };
  }
  return item;
}

export function mountExercise(root, item, api) {
  const safe = sanitize(item);
  if (!safe) return null;
  const fn = REGISTRY[safe.type] || mountChoice;
  const ex = fn(root, safe, api);
  ex.item = safe;
  return ex;
}
