// Full-screen session player: runs a queue of exercises, gives feedback, shows results.
import { h } from './dom.js';
import { icon } from './icons.js';
import { button, dialog, confetti, countUp, progressBar, speakerButton } from './components.js';
import { explanation } from './wordview.js';
import { mountExercise } from '../exercises/index.js';
import { applyResult, markIntroduced, claimKnown, SKILL } from '../core/learning.js';
import { finishSession, questText, questIcon, levelInfo } from '../core/gamify.js';
import { getWord } from '../core/vocab.js';
import { prodType, recogType } from '../core/session.js';
import { playSound, haptic } from '../core/feedback.js';
import { speak, stopSpeaking } from '../core/speech.js';
import { store } from '../core/store.js';
import { pick, pct, fmt, formatClock, reducedMotion } from '../core/util.js';

const PRAISE = ['Richtig!', 'Super!', 'Stark!', 'Genau!', 'Ausgezeichnet!', 'Klasse!', 'Sehr gut!'];
const MEANING_AFTER = new Set(['listen_mc', 'listen_type', 'def_mc', 'synonym', 'antonym', 'cloze_mc', 'cloze_type', 'mc_de_en', 'type_de_en']);

let active = null;
export const isPlaying = () => !!active;

/**
 * @param {object} session
 *  kind: lesson | profi | review | test | exam | jump | placement | practice
 *  title, items, requeue (default true), passMark, allowKnown,
 *  nextItems(state) → more items when the queue runs dry (adaptive tests),
 *  onAnswer(item, res), onFinish(summary) → { title, subtitle, body }, onClose(), retry()
 */
export function startSession(session) {
  if (active) active.destroy();
  const S = { requeue: true, allowKnown: false, ...session };
  const st = {
    queue: S.items.slice(),
    done: 0,
    answers: 0,
    correct: 0,
    wrong: 0,
    combo: 0,
    maxCombo: 0,
    bonus: 0,
    reviewCorrect: 0,
    listening: 0,
    typed: 0,
    speaking: 0,
    newWords: new Set(),
    mistakes: new Map(),
    requeues: new Map(),
    activeMs: 0,
    itemStart: Date.now(),
    phase: 'answer',
    ex: null,
    item: null,
    canCheck: false,
    footerMode: 'check',
    progress: 0,
  };

  // ----- DOM -----
  const bar = h('div', { class: 'pbar-fill' });
  const pbar = h('div', { class: 'pbar', role: 'progressbar', 'aria-label': 'Fortschritt', 'aria-valuemin': '0', 'aria-valuemax': '100' }, bar);
  const combo = h('div', { class: 'combo', 'aria-live': 'polite' });
  const closeBtn = h('button', { type: 'button', class: 'icon-btn player-close', 'aria-label': 'Session beenden', onClick: confirmQuit }, icon('x', { size: 24 }));
  const header = h('header', { class: 'player-head' }, closeBtn, pbar, combo);
  const stage = h('div', { class: 'player-stage' });
  const scroller = h('main', { class: 'player-scroll' }, stage);
  const fb = h('div', { class: 'fb', hidden: true });
  const actions = h('div', { class: 'foot-actions' });
  const footer = h('footer', { class: 'player-foot' }, h('div', { class: 'foot-inner' }, fb, actions));
  const root = h('div', { class: `player kind-${S.kind}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': S.title || 'Lektion' }, header, scroller, footer);

  document.body.append(root);
  document.body.classList.add('is-playing');
  const prevScroll = window.scrollY;

  // Keep the footer above the iOS keyboard.
  const vv = window.visualViewport;
  const fit = () => {
    if (!vv) return;
    root.style.height = `${vv.height}px`;
    root.style.transform = `translateY(${vv.offsetTop}px)`;
  };
  vv?.addEventListener('resize', fit);
  vv?.addEventListener('scroll', fit);
  fit();

  function setProgress() {
    const remaining = st.queue.length + (st.phase === 'answer' && st.item ? 1 : 0);
    // Adaptive sessions grow while running: measure against an estimate instead.
    const p = S.estimate ? Math.min(0.95, st.done / S.estimate) : st.done / Math.max(1, st.done + remaining);
    st.progress = Math.max(st.progress, p);
    bar.style.width = `${st.progress * 100}%`;
    pbar.setAttribute('aria-valuenow', String(Math.round(st.progress * 100)));
  }

  function setCombo() {
    if (st.combo >= 3) {
      combo.replaceChildren(icon('flame', { size: 18, fill: true }), h('span', null, st.combo));
      combo.classList.add('is-on');
      combo.classList.remove('pop');
      void combo.offsetWidth;
      combo.classList.add('pop');
      combo.setAttribute('aria-label', `${st.combo} richtige Antworten in Folge`);
    } else {
      combo.classList.remove('is-on');
      combo.replaceChildren();
    }
  }

  // ----- Footer -----
  let primaryBtn = null;
  function renderActions(mode) {
    st.footerMode = mode;
    actions.replaceChildren();
    primaryBtn = null;
    if (mode === 'check' || mode === 'none') {
      if (mode === 'check' && st.ex?.giveUp) actions.append(button('Weiß ich nicht', { variant: 'ghost', onClick: giveUp, cls: 'btn-skip' }));
      primaryBtn = button('Prüfen', { variant: 'primary', onClick: doCheck, disabled: true, cls: 'btn-check' });
      actions.append(primaryBtn);
      st.canCheck = false;
      if (mode === 'none') primaryBtn.hidden = true;
    } else if (mode === 'continue') {
      if (S.allowKnown && !S.items.some((x) => x.noKnow)) actions.append(button('Kenne ich schon', { variant: 'ghost', onClick: claimKnownNow, cls: 'btn-skip' }));
      primaryBtn = button('Weiter', { variant: 'primary', onClick: continueIntro });
      actions.append(primaryBtn);
    } else if (mode === 'speak') {
      actions.append(button('Gerade nicht möglich', { variant: 'ghost', onClick: () => submit({ skipped: true }), cls: 'btn-skip' }));
    } else if (mode === 'feedback') {
      primaryBtn = button('Weiter', { variant: st.lastTone === 'wrong' ? 'danger' : st.lastTone === 'warn' ? 'warn' : 'success', onClick: next, cls: 'btn-continue' });
      actions.append(primaryBtn);
      setTimeout(() => {
        if (!st.ex?.keepFocus && document.activeElement?.tagName !== 'INPUT') primaryBtn?.focus({ preventScroll: true });
      }, 30);
    }
  }

  const api = {
    ready(v) {
      st.canCheck = !!v;
      if (primaryBtn && st.footerMode === 'check') primaryBtn.disabled = !v;
    },
    submit: (res) => submit(res),
  };

  // ----- Flow -----
  function next() {
    stopSpeaking();
    st.ex?.destroy?.();
    if (!st.queue.length && S.nextItems) {
      const more = S.nextItems(st);
      if (more?.length) st.queue.push(...more);
    }
    if (!st.queue.length) {
      finish();
      return;
    }
    const item = st.queue.shift();
    st.item = item;
    st.phase = 'answer';
    st.itemStart = Date.now();
    footer.className = 'player-foot';
    fb.hidden = true;
    fb.replaceChildren();
    stage.replaceChildren();
    scroller.scrollTop = 0;
    const ex = mountExercise(stage, item, api);
    if (!ex) {
      next();
      return;
    }
    st.ex = ex;
    st.item = ex.item;
    stage.classList.remove('enter');
    void stage.offsetWidth;
    stage.classList.add('enter');
    renderActions(ex.footer || 'check');
    setProgress();
    ex.focus?.();
    if (ex.onShow) setTimeout(ex.onShow, reducedMotion() ? 50 : 260);
  }

  function trackTime() {
    st.activeMs += Math.min(Date.now() - st.itemStart, 120_000);
  }

  function continueIntro() {
    if (st.phase !== 'answer') return;
    trackTime();
    if (markIntroduced(st.item.id)) st.newWords.add(st.item.id);
    st.done += 1;
    next();
  }

  function claimKnownNow() {
    const id = st.item.id;
    claimKnown(id);
    trackTime();
    st.done += 1;
    st.queue = st.queue.filter((x) => x.id !== id && !(x.ids && x.ids.includes(id)));
    const w = getWord(id);
    st.queue.push({ type: prodType(w, 1), id, verify: true, skill: 'a' });
    next();
  }

  function doCheck() {
    if (st.phase !== 'answer' || !st.canCheck || !st.ex?.check) return;
    const res = st.ex.check();
    if (res) submit(res);
  }

  function giveUp() {
    if (st.phase !== 'answer' || !st.ex?.giveUp) return;
    submit(st.ex.giveUp());
  }

  function retryItem(item) {
    const w = getWord(item.id);
    if (!w) return null;
    const skill = SKILL[item.type] || 'p';
    const type = skill === 'a' ? prodType(w, 0) : recogType(w, 0);
    return { type, id: item.id, retry: true, fresh: item.fresh, review: item.review, verify: item.verify };
  }

  function submit(res) {
    if (st.phase !== 'answer') return;
    trackTime();
    const item = st.item;
    if (res.skipped) {
      st.done += 1;
      next();
      return;
    }
    st.phase = 'feedback';
    st.done += 1;
    st.answers += 1;
    if (!res.noSrs && !item.noSrs) applyResult(item, res);
    S.onAnswer?.(item, res);

    if (res.correct) {
      st.correct += 1;
      st.combo += 1;
      if (st.combo % 5 === 0) st.bonus += 1;
      st.maxCombo = Math.max(st.maxCombo, st.combo);
      if (item.review) st.reviewCorrect += 1;
      if (item.type.startsWith('listen')) st.listening += 1;
      if (res.typed) st.typed += 1;
      if (res.speaking) st.speaking += 1;
      playSound('correct');
      haptic('success');
      window.dispatchEvent(new CustomEvent('lexio:fx', { detail: { kind: 'correct' } }));
    } else {
      st.wrong += 1;
      st.combo = 0;
      if (item.id) st.mistakes.set(item.id, (st.mistakes.get(item.id) || 0) + 1);
      if (res.match) res.graded?.filter((g) => g.grade < 2).forEach((g) => st.mistakes.set(g.id, (st.mistakes.get(g.id) || 0) + 1));
      playSound('wrong');
      haptic('wrong');
      if (S.requeue && item.id && !res.speaking) {
        const n = st.requeues.get(item.id) || 0;
        if (n < 2) {
          const r = retryItem(item);
          if (r) {
            st.requeues.set(item.id, n + 1);
            st.queue.push(r);
          }
        }
      }
      const w = res.wordId && getWord(res.wordId);
      if (w && store.state.settings.autoplay && !res.match) setTimeout(() => speak(w.en), 250);
    }
    setCombo();
    showFeedback(res, item);
    setProgress();
  }

  function showFeedback(res, item) {
    const w = res.wordId ? getWord(res.wordId) : null;
    let tone = res.correct ? 'correct' : 'wrong';
    if (res.match && !res.correct) tone = 'warn';
    st.lastTone = tone;
    let title;
    const body = [];

    if (res.match) {
      title = res.correct ? pick(PRAISE) : 'Alle Paare gefunden';
      if (!res.correct) body.push(h('p', { class: 'fb-note' }, `Verwechselt: ${res.confusions.join(' · ')}`));
    } else if (res.speaking) {
      title = res.correct ? 'Gut ausgesprochen!' : 'Noch nicht ganz';
      body.push(h('p', { class: 'fb-note' }, `Erkannt: „${res.given}“ · Ziel: „${res.expected}“`));
    } else if (res.correct) {
      title = res.close ? 'Auch richtig!' : res.typo ? 'Richtig, mit kleinem Tippfehler' : pick(PRAISE);
      if (res.note) body.push(h('p', { class: 'fb-note' }, res.note));
      if (res.typo) body.push(h('p', { class: 'fb-note' }, 'Richtig geschrieben: ', h('strong', null, res.expected)));
      if (w && !res.typo && !res.close) {
        if (MEANING_AFTER.has(item.type)) body.push(h('p', { class: 'fb-note' }, h('strong', { lang: 'en' }, w.en), ` = ${w.de}`));
        else if ((item.type === 'mc_en_de' || item.type === 'type_en_de') && w.alt.length) body.push(h('p', { class: 'fb-note' }, `Auch möglich: ${w.alt.join(', ')}`));
      }
      if (item.verify) body.push(h('p', { class: 'fb-note' }, 'Bestätigt – dieses Wort fragen wir nur noch selten ab.'));
    } else {
      title = res.gaveUp ? 'Kein Problem, hier ist die Lösung' : 'Nicht ganz';
      body.push(h('div', { class: 'fb-answer' }, h('span', null, 'Richtige Lösung'), h('strong', { lang: item.type === 'type_en_de' || item.type === 'mc_en_de' || item.type === 'listen_mc' ? 'de' : 'en' }, res.expected)));
      if (res.chosenWordId) {
        const o = getWord(res.chosenWordId);
        if (o) body.push(h('p', { class: 'fb-note' }, h('strong', { lang: 'en' }, o.en), ` bedeutet „${o.de}“.`));
      }
      if (w) body.push(explanation(w));
    }

    footer.className = `player-foot is-${tone}`;
    fb.replaceChildren(
      h('div', { class: 'fb-title' }, h('span', { class: 'fb-icon' }, icon(tone === 'correct' ? 'check' : tone === 'warn' ? 'link' : 'x', { size: 22 })), h('span', null, title)),
      ...body,
    );
    fb.hidden = false;
    renderActions('feedback');
  }

  // ----- Finish -----
  function finish() {
    st.phase = 'results';
    const acc = st.answers ? st.correct / st.answers : 1;
    const sum = {
      kind: S.kind,
      title: S.title,
      answers: st.answers,
      correct: st.correct,
      wrong: st.wrong,
      acc,
      bonus: st.bonus,
      maxCombo: st.maxCombo,
      newWords: st.newWords.size,
      seconds: Math.round(st.activeMs / 1000),
      perfect: st.wrong === 0 && st.answers > 0,
      reviewCorrect: st.reviewCorrect,
      listening: st.listening,
      typed: st.typed,
      speaking: st.speaking,
      passMark: S.passMark || null,
      mistakes: [...st.mistakes.keys()],
    };
    sum.passed = S.passMark ? acc >= S.passMark : true;
    const extra = S.onFinish?.(sum, st) || {};
    const award = finishSession(sum);
    renderResults(sum, award, extra);
  }

  function renderResults(sum, award, extra) {
    root.classList.add('is-results');
    header.replaceChildren(h('div', { class: 'player-head-spacer' }));
    const failed = sum.passMark && !sum.passed;
    const titles = {
      lesson: 'Lektion geschafft!',
      profi: 'Profi-Runde geschafft!',
      review: 'Wiederholung geschafft!',
      test: 'Zwischenprüfung bestanden!',
      exam: 'Abschlussprüfung bestanden!',
      jump: 'Sprung geschafft!',
      placement: 'Einstufung abgeschlossen',
      practice: 'Training beendet',
    };
    const heroIcon = failed ? 'repeat' : { exam: 'crown', test: 'flag', placement: 'target', jump: 'bolt' }[sum.kind] || 'star';

    const xpEl = h('strong', null, '0');
    const tiles = h(
      'div',
      { class: 'res-tiles' },
      h('div', { class: 'res-tile tone-yellow' }, h('span', { class: 'res-tile-label' }, 'XP'), h('div', { class: 'res-tile-val' }, icon('bolt', { size: 20, fill: true }), h('span', null, '+'), xpEl)),
      h('div', { class: 'res-tile tone-green' }, h('span', { class: 'res-tile-label' }, 'Genauigkeit'), h('div', { class: 'res-tile-val' }, icon('target', { size: 20 }), h('strong', null, pct(sum.acc)))),
      h('div', { class: 'res-tile tone-blue' }, h('span', { class: 'res-tile-label' }, 'Zeit'), h('div', { class: 'res-tile-val' }, icon('clock', { size: 20 }), h('strong', null, formatClock(sum.seconds)))),
    );

    const rows = [];
    if (sum.newWords) rows.push(row('sparkle', `${sum.newWords} neue ${sum.newWords === 1 ? 'Wort' : 'Wörter'} gelernt`, 'green'));
    if (sum.maxCombo >= 5) rows.push(row('flame', `Beste Serie: ${sum.maxCombo} richtige Antworten in Folge`, 'orange'));
    if (award.streak.extended) rows.push(row('flame', `${award.streak.after} ${award.streak.after === 1 ? 'Tag' : 'Tage'} in Folge gelernt`, 'orange', 'is-streak'));
    if (award.levelUp) rows.push(row('medal', `Level ${award.levelUp} erreicht!`, 'indigo', 'is-level'));
    if (award.goal.reachedNow) rows.push(row('target', `Tagesziel erreicht: ${award.goal.after} von ${award.goal.target} XP`, 'green'));
    for (const q of award.quests) rows.push(row(questIcon(q), `Tagesaufgabe erledigt: ${questText(q)}`, 'blue'));
    for (const a of award.achievements) rows.push(row(a.icon, `Erfolg freigeschaltet: ${a.title}`, 'yellow', 'is-achievement'));

    const goalBox = !award.goal.reachedNow
      ? h('div', { class: 'res-goal' }, h('div', { class: 'res-goal-label' }, h('span', null, 'Tagesziel'), h('span', null, `${Math.min(award.goal.after, award.goal.target)} / ${award.goal.target} XP`)), progressBar(award.goal.after / award.goal.target, { color: 'yellow', label: 'Tagesziel' }))
      : null;

    const mistakeWords = sum.mistakes.map(getWord).filter(Boolean).slice(0, 12);
    const mistakesBox = mistakeWords.length
      ? h(
          'details',
          { class: 'res-mistakes', open: failed },
          h('summary', null, `${mistakeWords.length} ${mistakeWords.length === 1 ? 'Wort' : 'Wörter'} zum Merken`),
          h('ul', null, mistakeWords.map((w) => h('li', null, speakerButton(w.en, { size: 18, cls: 'is-inline' }), h('strong', { lang: 'en' }, w.en), h('span', null, w.de)))),
        )
      : null;

    stage.replaceChildren(
      h(
        'div',
        { class: `results ${failed ? 'is-failed' : 'is-passed'}` },
        h('div', { class: 'res-hero' }, h('div', { class: 'res-badge' }, icon(heroIcon, { size: 54, fill: true }))),
        h('h1', { class: 'res-title' }, extra.title || (failed ? 'Knapp daneben' : titles[sum.kind] || 'Geschafft!')),
        h('p', { class: 'res-sub' }, extra.subtitle || (failed ? `Zum Bestehen brauchst du ${pct(sum.passMark)}. Schau dir die Wörter unten an und versuch es gleich noch einmal.` : sum.perfect ? 'Ohne einen einzigen Fehler. Stark!' : 'Weiter so – jede Session festigt deinen Wortschatz.')),
        extra.body || null,
        tiles,
        rows.length ? h('ul', { class: 'res-rows' }, rows) : null,
        goalBox,
        mistakesBox,
      ),
    );
    scroller.scrollTop = 0;
    footer.className = 'player-foot is-results';
    fb.hidden = true;
    actions.replaceChildren();
    if (failed && S.retry) {
      actions.append(button('Später', { variant: 'ghost', onClick: close, cls: 'btn-skip' }));
      primaryBtn = button('Nochmal versuchen', { variant: 'primary', onClick: () => { close(); S.retry(); } });
    } else {
      primaryBtn = button(extra.cta || 'Weiter', { variant: 'primary', onClick: close });
    }
    actions.append(primaryBtn);
    setTimeout(() => primaryBtn.focus({ preventScroll: true }), 50);

    countUp(xpEl, award.xp, { duration: 900 });
    if (!failed) {
      playSound(award.levelUp ? 'levelup' : 'complete');
      haptic('celebrate');
      if (sum.perfect || award.goal.reachedNow || award.levelUp || ['test', 'exam', 'jump'].includes(sum.kind) || award.achievements.length) confetti();
    }
  }

  function row(ic, text, tone, cls = '') {
    return h('li', { class: `res-row tone-${tone} ${cls}` }, h('span', { class: 'res-row-icon' }, icon(ic, { size: 20, fill: true })), h('span', null, text));
  }

  // ----- Quit / close -----
  async function confirmQuit() {
    if (st.phase === 'results') {
      close();
      return;
    }
    if (st.answers === 0 && st.done === 0) {
      close();
      return;
    }
    const ok = await dialog({
      title: 'Session beenden?',
      message: 'Die XP dieser Session gehen verloren. Bereits beantwortete Vokabeln bleiben in deinem Lernstand gespeichert.',
      icon: 'alert',
      actions: [
        { label: 'Weiterlernen', value: false, variant: 'primary', cancel: true },
        { label: 'Beenden', value: true, variant: 'danger-ghost' },
      ],
    });
    if (ok) close();
  }

  function onKey(e) {
    if (document.querySelector('.dialog-backdrop')) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      confirmQuit();
      return;
    }
    if (e.key === 'Enter' && !e.isComposing) {
      if (st.phase === 'feedback' || st.phase === 'results') {
        e.preventDefault();
        primaryBtn?.click();
      } else if (st.phase === 'answer') {
        if (st.footerMode === 'continue') {
          e.preventDefault();
          continueIntro();
        } else if (st.canCheck) {
          e.preventDefault();
          doCheck();
        }
      }
      return;
    }
    const inInput = e.target?.matches?.('input, textarea');
    if (!inInput && st.phase === 'answer' && /^[0-9]$/.test(e.key) && st.ex?.select && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      st.ex.select(e.key === '0' ? 9 : Number(e.key) - 1);
    }
  }
  document.addEventListener('keydown', onKey);

  function destroy() {
    st.ex?.destroy?.();
    stopSpeaking();
    document.removeEventListener('keydown', onKey);
    vv?.removeEventListener('resize', fit);
    vv?.removeEventListener('scroll', fit);
    root.remove();
    document.body.classList.remove('is-playing');
    window.scrollTo(0, prevScroll);
    active = null;
  }

  function close() {
    destroy();
    S.onClose?.();
    window.dispatchEvent(new CustomEvent('lexio:session-end'));
  }

  active = { destroy };
  // Test hook for automated walkthroughs (only with ?debug in the URL).
  if (location.search.includes('debug')) {
    window.__lexioDebug = { item: () => st.item, phase: () => st.phase, submit, next, continueIntro, state: st };
  }
  next();
  return active;
}

export function levelLine() {
  const l = levelInfo();
  return `Level ${l.level} · ${fmt(l.into)}/${fmt(l.need)} XP`;
}
