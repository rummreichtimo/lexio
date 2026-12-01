// Quick checks for answer matching — run: node tools/answer-test.mjs
import { checkAnswer } from '../js/core/answer.js';

const cases = [
  ['mitgate', ['mitigate'], 'en', true, true],
  ['to mitigate', ['mitigate'], 'en', true, false],
  ['abmilden', ['abmildern'], 'de', true, true],
  ['Herausforderung', ['die Herausforderung'], 'de', true, false],
  ['verbessern', ['(sich) verbessern'], 'de', true, false],
  ['sich verbessern', ['(sich) verbessern'], 'de', true, false],
  ['beschweren', ['sich beschweren'], 'de', true, false],
  ['Haushaltsgeraet', ['das Haushaltsgerät'], 'de', true, false],
  ['colour', ['color'], 'en', true, false],
  ['analyze', ['analyse'], 'en', true, false],
  ['centre', ['center'], 'en', true, false],
  ['well being', ['well-being'], 'en', true, false],
  ['pull someones leg', ["pull someone's leg"], 'en', true, false],
  ['give up', ['give up'], 'en', true, false],
  ['ausstehend', ['herausragend', 'hervorragend', 'ausstehend'], 'de', true, false],
  ['cat', ['car'], 'en', false, false],
  ['effect', ['affect'], 'en', false, false, (c) => c === 'effect'],
  ['überzeugen', ['jdn. überzeugen'], 'de', true, false],
];
let fail = 0;
for (const [input, accepted, lang, ok, typo, other] of cases) {
  const r = checkAnswer(input, accepted, { lang, isOtherWord: other });
  const pass = r.ok === ok && (!ok || r.typo === typo);
  if (!pass) fail++;
  console.log(`${pass ? 'OK  ' : 'FAIL'} ${input.padEnd(20)} → ${JSON.stringify(accepted).padEnd(40)} ok=${r.ok} typo=${r.typo}`);
}
console.log(fail ? `\n${fail} Fehler` : '\nAlle Fälle bestanden.');
process.exitCode = fail ? 1 : 0;
