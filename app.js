// ===== СБОРКА ДАННЫХ ИЗ window.MODULES =====
// Ключи модулей вида "8-m1", "5-m2" и т.д. Группируем по классу.
const DATA = (() => {
  const mods = window.MODULES || {};
  const byClass = {};
  Object.keys(mods).forEach(key => {
    const classId = key.split('-')[0];
    if (!byClass[classId]) byClass[classId] = [];
    byClass[classId].push({ id: key, name: mods[key].name, lessons: mods[key].lessons });
  });
  const classNames = { "5": "5 класс", "6": "6 класс", "7": "7 класс", "8": "8 класс (Spotlight)" };
  return Object.keys(byClass)
    .sort((a, b) => Number(a) - Number(b))
    .map(classId => ({
      id: classId,
      name: classNames[classId] || (classId + " класс"),
      modules: byClass[classId].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))
    }));
})();

// ===== УТИЛИТЫ =====
const app = document.getElementById('app');
const $ = (sel, root = document) => root.querySelector(sel);

function shuffle(a){
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--){
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
function escapeHtml(s){
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function escapeAttr(s){ return escapeHtml(s); }
function normalize(s){
  return String(s || '').toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[-–—]/g, ' ')
    .replace(/[(),.!?'’"]/g, '')
    .replace(/\s+/g, ' ').trim();
}
function isLetter(ch){ return /^[a-zA-Z]$/.test(ch); }
function plural(n, forms){
  const n10 = n % 10, n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return forms[0];
  if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return forms[1];
  return forms[2];
}
function isPhraseLesson(l){ return l.id.endsWith('-phr'); }
function itemsLabel(l, n){
  const forms = isPhraseLesson(l) ? ['фраза','фразы','фраз'] : ['слово','слова','слов'];
  return `${n} ${plural(n, forms)}`;
}

// ===== СИНОНИМЫ ДЛЯ РУССКОГО ПЕРЕВОДА =====
function getRuVariants(ru){
  const raw = String(ru || '');
  const variants = new Set();
  const add = s => { const n = normalize(s); if (n.length >= 2) variants.add(n); };
  add(raw);
  const proc = s => {
    s.split(/[,;]/).forEach(part => {
      const p = part.trim();
      if (!p) return;
      add(p.replace(/\([^)]*\)/g, ' '));
      add(p.replace(/[()]/g, ' '));
    });
  };
  proc(raw.replace(/\(ся\)/g, 'ся'));
  proc(raw.replace(/\(ся\)/g, ''));
  proc(raw);
  return [...variants];
}

// ===== ПРОГРЕСС =====
const STORE_KEY = 'english_words_progress_v7';
function loadProgress(){
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; }
  catch(e){ return {}; }
}
function saveProgress(p){
  try { localStorage.setItem(STORE_KEY, JSON.stringify(p)); } catch(e){}
}

// ===== СОСТОЯНИЕ =====
const state = {
  view: 'home', classId: null, moduleId: null, lessonId: null,
  tasks: [], index: 0, correct: 0, mistakes: [], answered: false, selected: null
};

function getClass(id){ return DATA.find(c => c.id === id); }
function getModule(cls, id){ return cls.modules.find(m => m.id === id); }
function getLesson(mod, id){ return mod.lessons.find(l => l.id === id); }

// ===== ГЕНЕРАЦИЯ ЗАДАНИЙ =====
const TASK_TYPES = ['letters','choose-letter','choose-ru','choose-en','type-en','type-ru'];

function buildTasks(words){
  const typePool = shuffle(TASK_TYPES);
  const shuffled = shuffle(words);
  return shuffled.map((w, i) => makeTask(typePool[i % typePool.length], w, words));
}
function makeTask(type, word, pool){
  const task = { type, word };
  if (type === 'letters'){
    task.blanks = pickBlanks(word.en);
  } else if (type === 'choose-letter'){
    task.blankIndex = pickLetterIndex(word.en);
    const correct = word.en[task.blankIndex].toLowerCase();
    const abc = 'abcdefghijklmnopqrstuvwxyz'.split('');
    const wrong = [];
    while (wrong.length < 3){
      const ch = abc[Math.floor(Math.random() * 26)];
      if (ch !== correct && !wrong.includes(ch)) wrong.push(ch);
    }
    task.options = shuffle([correct, ...wrong]);
  } else if (type === 'choose-ru' || type === 'choose-en'){
    const distractors = shuffle(pool.filter(w => w.en !== word.en)).slice(0, 3);
    task.options = shuffle([word, ...distractors]);
  }
  return task;
}
function pickBlanks(word){
  const pos = [];
  for (let i = 0; i < word.length; i++) if (isLetter(word[i])) pos.push(i);
  if (pos.length <= 2) return [pos[0] ?? 0];
  const cand = pos.slice(1);
  const isPhr = word.trim().includes(' ');
  const desired = isPhr ? 2 : Math.round(pos.length * 0.35);
  return shuffle(cand).slice(0, Math.max(1, Math.min(cand.length, 3, desired))).sort((a, b) => a - b);
}
function pickLetterIndex(word){
  const pos = [];
  for (let i = 0; i < word.length; i++) if (isLetter(word[i])) pos.push(i);
  if (pos.length <= 1) return pos[0] ?? 0;
  const cand = pos.slice(1);
  return cand[Math.floor(Math.random() * cand.length)];
}

// ===== РЕНДЕР =====
function render(){
  if (!DATA.length){
    app.innerHTML = '<div class="card"><h2>Данные пока не подключены</h2><p class="muted">Файлы data/8-m1.js … data/8-m8.js ещё не добавлены.</p></div>';
    return;
  }
  if (state.view === 'home') renderHome();
  else if (state.view === 'class') renderClass();
  else if (state.view === 'module') renderModule();
  else if (state.view === 'lesson') renderLesson();
  else if (state.view === 'quiz') renderQuiz();
  else if (state.view === 'result') renderResult();
}

function renderHome(){
  app.innerHTML = `
    <div class="card">
      <h2>Выбери класс</h2>
      <p class="muted">Выбери модуль и урок, посмотри слова/фразы, затем нажми «Проверить себя».</p>
    </div>
    ${DATA.map(c => `
      <button type="button" class="list-item" data-class="${c.id}">
        <div>
          <div class="li-title">${escapeHtml(c.name)}</div>
          <div class="li-sub">${c.modules.length} ${plural(c.modules.length, ['модуль','модуля','модулей'])}</div>
        </div>
        <div class="chev">→</div>
      </button>
    `).join('')}
  `;
  app.querySelectorAll('[data-class]').forEach(el => el.addEventListener('click', () => {
    state.classId = el.dataset.class;
    state.view = 'class';
    render();
  }));
}

function renderClass(){
  const cls = getClass(state.classId);
  app.innerHTML = `
    <div class="topbar"><button class="back" id="back">← Классы</button></div>
    <h2>${escapeHtml(cls.name)}</h2>
    ${cls.modules.map(m => {
      const totalWords = m.lessons.reduce((s, l) => s + l.words.length, 0);
      const lessonsWord = `${m.lessons.length} ${plural(m.lessons.length, ['урок','урока','уроков'])}`;
      return `<button type="button" class="list-item" data-module="${m.id}">
        <div>
          <div class="li-title">${escapeHtml(m.name)}</div>
          <div class="li-sub">${lessonsWord} · ${totalWords} ${plural(totalWords, ['слово и фраза','слова и фразы','слов и фраз'])}</div>
        </div>
        <div class="chev">→</div>
      </button>`;
    }).join('')}
  `;
  $('#back').addEventListener('click', () => { state.view = 'home'; render(); });
  app.querySelectorAll('[data-module]').forEach(el => el.addEventListener('click', () => {
    state.moduleId = el.dataset.module;
    state.view = 'module';
    render();
  }));
}

function renderModule(){
  const cls = getClass(state.classId);
  const mod = getModule(cls, state.moduleId);
  const progress = loadProgress();
  app.innerHTML = `
    <div class="topbar"><button class="back" id="back">← ${escapeHtml(cls.name)}</button></div>
    <h2>${escapeHtml(mod.name)}</h2>
    ${mod.lessons.map(l => {
      const key = state.classId + '|' + state.moduleId + '|' + l.id;
      const p = progress[key];
      const badge = p ? `<span class="badge">${p.best}/${p.total}</span>` : '';
      return `<button type="button" class="list-item" data-lesson="${l.id}">
        <div>
          <div class="li-title">${escapeHtml(l.name)}</div>
          <div class="li-sub">${itemsLabel(l, l.words.length)}</div>
        </div>
        <div class="row-right">${badge}<span class="chev">→</span></div>
      </button>`;
    }).join('')}
  `;
  $('#back').addEventListener('click', () => { state.view = 'class'; render(); });
  app.querySelectorAll('[data-lesson]').forEach(el => el.addEventListener('click', () => {
    state.lessonId = el.dataset.lesson;
    state.view = 'lesson';
    render();
  }));
}

function renderLesson(){
  const cls = getClass(state.classId);
  const mod = getModule(cls, state.moduleId);
  const lesson = getLesson(mod, state.lessonId);
  const progress = loadProgress();
  const key = state.classId + '|' + state.moduleId + '|' + lesson.id;
  const p = progress[key];
  const isPhr = isPhraseLesson(lesson);
  app.innerHTML = `
    <div class="topbar"><button class="back" id="back">← ${escapeHtml(mod.name)}</button></div>
    <h2>${escapeHtml(lesson.name)}</h2>
    ${p ? `<div class="muted" style="margin-bottom:12px">Лучший результат: ${p.best}/${p.total}</div>` : ''}
    <div class="card">
      <h3>${isPhr ? 'Фразы урока' : 'Слова урока'}</h3>
      <div class="words">
        ${lesson.words.map(w => `<div class="word-row"><span class="w-en">${escapeHtml(w.en)}</span><span class="w-ru">${escapeHtml(w.ru)}</span></div>`).join('')}
      </div>
      <button type="button" class="btn primary big" id="start">Проверить себя</button>
    </div>
  `;
  $('#back').addEventListener('click', () => { state.view = 'module'; render(); });
  $('#start').addEventListener('click', startQuiz);
}

// ===== ВИКТОРИНА =====
function startQuiz(){
  const cls = getClass(state.classId);
  const mod = getModule(cls, state.moduleId);
  const lesson = getLesson(mod, state.lessonId);
  state.tasks = buildTasks(lesson.words);
  state.index = 0;
  state.correct = 0;
  state.mistakes = [];
  state.answered = false;
  state.selected = null;
  state.view = 'quiz';
  render();
}

function optionsHtml(options, labelFn, valueFn){
  return `<div class="options">${options.map(o => {
    const label = labelFn ? labelFn(o) : o;
    const value = valueFn ? valueFn(o) : o;
    return `<button type="button" class="opt" data-value="${escapeAttr(value)}">${escapeHtml(label)}</button>`;
  }).join('')}</div>`;
}

function renderWordBoxes(word, blankIndices, isSetOfBlanks){
  return word.split('').map((ch, i) => {
    if (ch === ' ') return `<span class="letter-space"></span>`;
    if (!isLetter(ch)) return `<span class="letter-box punct">${escapeHtml(ch)}</span>`;
    if (isSetOfBlanks && blankIndices.includes(i))
      return `<input class="letter-input" maxlength="1" type="text" autocomplete="off" autocapitalize="off" spellcheck="false">`;
    if (!isSetOfBlanks && i === blankIndices)
      return `<span class="letter-box blank">?</span>`;
    return `<span class="letter-box">${escapeHtml(ch)}</span>`;
  }).join('');
}

function renderQuiz(){
  const t = state.tasks[state.index];
  const total = state.tasks.length;
  let label = '', prompt = '', area = '';
  if (t.type === 'letters'){
    label = 'Вставь пропущенные буквы';
    prompt = `<div class="word-display ru">${escapeHtml(t.word.ru)}</div>
              <div class="word-display">${renderWordBoxes(t.word.en, t.blanks, true)}</div>`;
  } else if (t.type === 'choose-letter'){
    label = 'Выбери пропущенную букву';
    prompt = `<div class="word-display ru">${escapeHtml(t.word.ru)}</div>
              <div class="word-display">${renderWordBoxes(t.word.en, t.blankIndex, false)}</div>`;
    area = optionsHtml(t.options);
  } else if (t.type === 'choose-ru'){
    label = 'Выбери перевод';
    prompt = `<div class="word-display big">${escapeHtml(t.word.en)}</div>`;
    area = optionsHtml(t.options, w => w.ru, w => w.en);
  } else if (t.type === 'choose-en'){
    label = 'Выбери английское слово/фразу';
    prompt = `<div class="word-display big">${escapeHtml(t.word.ru)}</div>`;
    area = optionsHtml(t.options, w => w.en, w => w.en);
  } else if (t.type === 'type-en'){
    label = 'Напиши на английском';
    prompt = `<div class="word-display big">${escapeHtml(t.word.ru)}</div>`;
    area = `<input id="textAnswer" class="text-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Напиши слово или фразу...">`;
  } else if (t.type === 'type-ru'){
    label = 'Переведи на русский';
    prompt = `<div class="word-display big">${escapeHtml(t.word.en)}</div>`;
    area = `<input id="textAnswer" class="text-input" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Напиши перевод...">`;
  }
  app.innerHTML = `
    <div class="topbar">
      <button class="back" id="quit">← Выйти</button>
      <div class="counter">Вопрос ${state.index + 1} из ${total}</div>
    </div>
    <div class="progress"><div class="progress-bar" style="width:${Math.round(state.index / total * 100)}%"></div></div>
    <div class="card quiz-card">
      <div class="task-type">${label}</div>
      ${prompt}
      <div class="answer-area">${area}</div>
      <div class="feedback" id="feedback"></div>
      <button type="button" class="btn primary big" id="check">Проверить</button>
      <button type="button" class="btn big" id="next" style="display:none">Далее →</button>
    </div>
  `;
  bindQuizEvents(t);
}

function bindQuizEvents(t){
  $('#quit').addEventListener('click', () => { state.view = 'lesson'; render(); });
  app.querySelectorAll('.opt').forEach(btn => {
    btn.addEventListener('click', () => {
      if (state.answered) return;
      app.querySelectorAll('.opt').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      state.selected = btn.dataset.value;
    });
  });
  const inputs = app.querySelectorAll('.letter-input');
  inputs.forEach((inp, idx) => {
    inp.addEventListener('input', () => {
      inp.value = inp.value.replace(/[^a-zA-Z]/g, '').slice(0, 1);
      if (inp.value && idx < inputs.length - 1) inputs[idx + 1].focus();
    });
    inp.addEventListener('keydown', e => {
      if (e.key === 'Backspace' && !inp.value && idx > 0) inputs[idx - 1].focus();
      if (e.key === 'Enter'){ e.preventDefault(); checkAnswer(t); }
    });
  });
  if (inputs.length) inputs[0].focus();
  const ti = $('#textAnswer');
  if (ti){
    ti.addEventListener('keydown', e => {
      if (e.key === 'Enter'){ e.preventDefault(); checkAnswer(t); }
    });
    ti.focus();
  }
  $('#check').addEventListener('click', () => checkAnswer(t));
  $('#next').addEventListener('click', nextQuestion);
}

function showHint(msg){
  const fb = $('#feedback');
  fb.textContent = msg;
  fb.className = 'feedback hint';
}

function checkAnswer(t){
  if (state.answered) return;
  if (t.type === 'letters' && [...app.querySelectorAll('.letter-input')].some(i => !i.value.trim()))
    return showHint('Заполни все буквы');
  if ((t.type === 'choose-letter' || t.type === 'choose-ru' || t.type === 'choose-en') && !state.selected)
    return showHint('Выбери вариант');
  if ((t.type === 'type-en' || t.type === 'type-ru') && !($('#textAnswer')?.value.trim()))
    return showHint('Напиши ответ');

  let ok = false, cv = '', ct = '';
  if (t.type === 'letters'){
    const chars = t.word.en.split('');
    const ins = [...app.querySelectorAll('.letter-input')];
    t.blanks.forEach((pos, k) => chars[pos] = (ins[k].value || '').toLowerCase() || '_');
    ok = normalize(chars.join('')) === normalize(t.word.en);
    cv = t.word.en; ct = t.word.en;
  } else if (t.type === 'choose-letter'){
    cv = t.word.en[t.blankIndex].toLowerCase();
    ct = t.word.en;
    ok = normalize(state.selected) === normalize(cv);
  } else if (t.type === 'choose-ru' || t.type === 'choose-en'){
    cv = t.word.en;
    ct = t.type === 'choose-ru' ? t.word.ru : t.word.en;
    ok = normalize(state.selected) === normalize(t.word.en);
  } else if (t.type === 'type-en'){
    cv = t.word.en; ct = t.word.en;
    ok = normalize($('#textAnswer').value) === normalize(t.word.en);
  } else if (t.type === 'type-ru'){
    cv = t.word.ru; ct = t.word.ru;
    ok = getRuVariants(t.word.ru).includes(normalize($('#textAnswer').value));
  }

  state.answered = true;
  app.querySelectorAll('.opt').forEach(b => {
    b.disabled = true;
    b.classList.remove('selected');
    const v = normalize(b.dataset.value);
    if (v === normalize(cv)) b.classList.add('correct');
    else if (normalize(state.selected) === v) b.classList.add('wrong');
  });
  app.querySelectorAll('.letter-input, #textAnswer').forEach(el => el.disabled = true);

  const fb = $('#feedback');
  if (ok){ state.correct++; fb.textContent = '✓ Верно!'; fb.className = 'feedback ok'; }
  else {
    state.mistakes.push(t.word);
    fb.innerHTML = `✗ Неверно. Правильный ответ: <b>${escapeHtml(ct)}</b>`;
    fb.className = 'feedback bad';
  }
  $('#check').style.display = 'none';
  const nx = $('#next');
  nx.style.display = 'inline-block';
  nx.textContent = state.index === state.tasks.length - 1 ? 'Показать результат' : 'Далее →';
}

function nextQuestion(){
  if (state.index < state.tasks.length - 1){
    state.index++; state.answered = false; state.selected = null; renderQuiz();
  } else finishQuiz();
}

function finishQuiz(){
  const pr = loadProgress();
  const key = state.classId + '|' + state.moduleId + '|' + state.lessonId;
  const prev = pr[key];
  pr[key] = {
    best: prev ? Math.max(prev.best, state.correct) : state.correct,
    total: state.tasks.length,
    date: Date.now()
  };
  saveProgress(pr);
  state.view = 'result';
  render();
}

function renderResult(){
  const total = state.tasks.length;
  const correct = state.correct;
  const percent = Math.round(correct / total * 100);
  const cls = getClass(state.classId);
  const mod = getModule(cls, state.moduleId);
  const lesson = getLesson(mod, state.lessonId);
  const isPhr = isPhraseLesson(lesson);
  const mHtml = state.mistakes.length
    ? `<div class="mistakes"><h3>${isPhr ? 'Фразы, в которых ты ошибся' : 'Слова, в которых ты ошибся'}</h3>
        ${state.mistakes.map(w => `<div class="word-row"><span class="w-en">${escapeHtml(w.en)}</span><span class="w-ru">${escapeHtml(w.ru)}</span></div>`).join('')}
       </div>`
    : `<div class="perfect">Отлично! Ни одной ошибки 🎉</div>`;
  app.innerHTML = `
    <div class="card result-card">
      <div class="result-emoji">${percent >= 80 ? '🏆' : percent >= 50 ? '👍' : '📚'}</div>
      <h2>Результат</h2>
      <div class="result-score">${correct} / ${total}</div>
      <div class="result-sub">${escapeHtml(lesson.name)} · ${escapeHtml(mod.name)}</div>
      ${mHtml}
      <div class="result-actions">
        <button type="button" class="btn primary" id="again">Пройти ещё раз</button>
        <button type="button" class="btn" id="toLesson">К уроку</button>
      </div>
    </div>
  `;
  $('#again').addEventListener('click', startQuiz);
  $('#toLesson').addEventListener('click', () => { state.view = 'lesson'; render(); });
}

// ===== СТАРТ =====
render();
