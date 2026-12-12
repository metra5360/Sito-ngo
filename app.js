'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const cmp = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'uk');
const byPos = (a, b) => (a.position - b.position) || cmp(a.title, b.title);

/* ---------- Сховище (localStorage) ---------- */
const KEY = 'sitolingo.v1';
const blank = () => ({words:[],wordCats:[],gramCats:[],rules:[],lessons:[],exercises:[],quests:[],xp:[],name:'',nid:1});
let db = blank();
try { db = {...blank(), ...JSON.parse(localStorage.getItem(KEY))}; } catch (e) {}
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { alert('Не вдалося зберегти в браузері. Зробіть експорт JSON у Налаштуваннях.'); } };

/* ---------- Опис типів контенту ---------- */
const F = (k, l, t = 'text', o = {}) => ({k, l, t, ...o});
const ENT = {
  words: {title:'слово', sort:(a,b)=>cmp(a.word,b.word), search:['word','translation','description','examples'], filter:'catId',
    cols:['word','translation','pos','catId'], fields:[
      F('word','Слово Sitono','text',{req:1,h:'Слово'}), F('translation','Український переклад','text',{h:'Переклад'}),
      F('pos','Частина мови','combo',{h:'Частина мови',hint:'Вільний текст; підказки беруться з ваших записів.'}),
      F('catId','Категорія','fk',{fk:'wordCats',lab:'name',h:'Категорія'}),
      F('description','Опис','area'), F('examples','Приклади речень (кожен з нового рядка)','area',{rows:5})]},
  wordCats: {title:'категорію', sort:(a,b)=>cmp(a.name,b.name), search:['name','description'], unique:'name',
    cols:['name','description'], fields:[F('name','Назва категорії','text',{req:1,h:'Назва'}), F('description','Опис','area',{h:'Опис'})]},
  gramCats: {title:'граматичну категорію', sort:byPos, search:['title','description'],
    cols:['title','position'], fields:[F('title','Назва категорії','text',{req:1,h:'Назва'}), F('description','Опис','area'),
      F('position','Порядок (менше — вище)','int',{h:'Порядок'})]},
  rules: {title:'правило', sort:byPos, search:['title','explanation','examples','exceptions','notes'], filter:'catId',
    cols:['title','catId','difficulty'], fields:[
      F('title','Назва правила','text',{req:1,h:'Правило'}), F('catId','Категорія','fk',{fk:'gramCats',lab:'title',h:'Категорія'}),
      F('explanation','Пояснення','area',{rows:5}), F('examples','Приклади (кожен з нового рядка)','area',{rows:4}),
      F('exceptions','Винятки','area'), F('notes','Примітки','area'),
      F('difficulty','Складність (1–5)','select',{h:'Склад.'}), F('position','Порядок','int')]}
};
const fkLabel = (f, id) => (db[f.fk].find(r => r.id === id) || {})[f.lab] || '';

/* ---------- Універсальний редактор ---------- */
function editor(host, key) {
  const S = ENT[key], st = {id: null};
  host.innerHTML = `<div class="split"><section class="card"><div class="bar"><input id="q" placeholder="Пошук…">${S.filter ? '<select id="flt"></select>' : ''}</div>
    <div class="tw"><table><thead><tr>${S.cols.map(k => { const f = S.fields.find(f => f.k === k); return `<th>${esc(f.h || f.l)}</th>`; }).join('')}</tr></thead><tbody></tbody></table></div>
    <div class="foot"><span id="cnt"></span><button class="btn soft" id="new">+ Нове: ${esc(S.title)}</button></div></section>
    <section class="card form"><h3 id="ft"></h3><div id="fields"></div><div class="acts"><button class="btn" id="sv">Зберегти</button><button class="btn danger" id="del">Видалити</button><span id="st"></span></div></section></div>`;
  const $q = $('#q', host), $f = $('#flt', host), tb = $('tbody', host);
  const opts = (f, first) => `<option value="">${first}</option>` + db[f.fk].slice().sort((a,b)=>cmp(a[f.lab],b[f.lab])).map(r => `<option value="${r.id}">${esc(r[f.lab])}</option>`).join('');
  if ($f) $f.innerHTML = opts(S.fields.find(f => f.k === S.filter), 'Усі');
  const show = (k, r) => { const f = S.fields.find(f => f.k === k); return f.t === 'fk' ? fkLabel(f, r[k]) : r[k]; };

  const drawList = () => {
    const q = $q.value.trim().toLowerCase(), fv = $f ? $f.value : '';
    const rows = db[key].filter(r => (!fv || String(r[S.filter]) === fv) && (!q || S.search.some(k => String(r[k] ?? '').toLowerCase().includes(q)))).sort(S.sort);
    tb.innerHTML = rows.map(r => `<tr data-id="${r.id}" class="${r.id === st.id ? 'sel' : ''}">${S.cols.map(k => `<td>${esc(show(k, r))}</td>`).join('')}</tr>`).join('');
    $('#cnt', host).textContent = 'Записів: ' + rows.length;
  };
  const drawForm = () => {
    const r = db[key].find(x => x.id === st.id) || {};
    $('#ft', host).textContent = (st.id ? 'Редагування: ' : 'Нове: ') + S.title;
    $('#fields', host).innerHTML = S.fields.map(f => {
      const v = r[f.k] ?? (f.t === 'int' ? 0 : f.t === 'select' ? 1 : '');
      let c;
      if (f.t === 'area') c = `<textarea id="f_${f.k}" rows="${f.rows || 3}">${esc(v)}</textarea>`;
      else if (f.t === 'select') c = `<select id="f_${f.k}">${[1,2,3,4,5].map(n => `<option ${n == v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
      else if (f.t === 'fk') c = `<select id="f_${f.k}">${opts(f, '— не вибрано —')}</select>`;
      else {
        c = `<input id="f_${f.k}" type="${f.t === 'int' ? 'number' : 'text'}" value="${esc(v)}"${f.t === 'combo' ? ` list="dl_${f.k}"` : ''}>`;
        if (f.t === 'combo') c += `<datalist id="dl_${f.k}">${[...new Set(db[key].map(x => x[f.k]).filter(Boolean))].map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
      }
      return `<label>${esc(f.l)}${f.req ? ' *' : ''}</label>${c}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}`;
    }).join('');
    S.fields.filter(f => f.t === 'fk').forEach(f => { $('#f_' + f.k, host).value = r[f.k] ?? ''; });
    $('#del', host).disabled = !st.id;
    $('#st', host).textContent = '';
  };

  $q.oninput = drawList; if ($f) $f.onchange = drawList;
  tb.onclick = e => { const tr = e.target.closest('tr'); if (tr) { st.id = +tr.dataset.id; drawForm(); drawList(); } };
  $('#new', host).onclick = () => { st.id = null; drawForm(); drawList(); };
  $('#sv', host).onclick = () => {
    const o = {};
    for (const f of S.fields) {
      let v = $('#f_' + f.k, host).value.trim();
      if (f.req && !v) return alert(`Заповніть обов’язкове поле «${f.l}».`);
      if (f.t === 'int' || f.t === 'select') { v = Number(v); if (isNaN(v)) return alert(`Поле «${f.l}» має бути числом.`); }
      if (f.t === 'fk') v = v ? +v : null;
      o[f.k] = v;
    }
    const u = S.unique;
    if (u && db[key].some(x => x.id !== st.id && String(x[u]).toLowerCase() === o[u].toLowerCase())) return alert('Запис з такою назвою вже існує.');
    if (st.id) Object.assign(db[key].find(x => x.id === st.id), o); else { st.id = db.nid++; db[key].push({id: st.id, ...o}); }
    persist(); drawList(); drawForm(); $('#st', host).textContent = '✔ Збережено';
  };
  $('#del', host).onclick = () => {
    if (!st.id || !confirm('Видалити цей запис? Дію не можна скасувати.')) return;
    db[key] = db[key].filter(x => x.id !== st.id);
    Object.entries(ENT).forEach(([k2, E]) => E.fields.filter(f => f.fk === key).forEach(f => db[k2].forEach(r => { if (r[f.k] === st.id) r[f.k] = null; })));
    st.id = null; persist(); drawList(); drawForm();
  };
  drawList(); drawForm();
}

/* ---------- Екрани ---------- */
const ph = (title, stage, text) => h => { h.innerHTML = `<h1>${title}</h1><div class="card" style="margin-top:14px"><span class="badge">${stage}</span><p>${text}</p><div class="row"><button class="btn soft" data-go="content">Відкрити Редактор контенту</button></div></div>`; };

function home(h) {
  const n = {words: 'Слів у словнику', rules: 'Граматичних правил', lessons: 'Уроків', exercises: 'Вправ', quests: 'Квестів'};
  const xp = db.xp.reduce((s, x) => s + (x.amount || 0), 0);
  const empty = !db.words.length && !db.rules.length && !db.lessons.length;
  h.innerHTML = `<h1>${db.name ? 'Вітаємо, ' + esc(db.name) + '!' : 'Вітаємо в Sitołingo!'}</h1><p class="sub">Ваша персональна платформа для створення та вивчення мови Sitono.</p>
    <div class="stats">${Object.entries(n).map(([k, l]) => `<div class="card stat"><b>${db[k].length}</b><span>${l}</span></div>`).join('')}<div class="card stat"><b>${xp}</b><span>Зароблено XP</span></div></div>
    <div class="card"><h3 style="margin-top:0">З чого почати</h3><p class="sub">${empty ? 'Курс поки порожній — і це правильно: весь зміст створюєте ви. У Редакторі контенту додайте категорії, слова та граматичні правила. Уроки, вправи й квести з’являться на наступних етапах.' : 'Продовжуйте наповнювати курс у Редакторі контенту. Лічильники оновлюються автоматично.'}</p>
    <div class="row"><button class="btn" data-go="content">Відкрити Редактор контенту</button><button class="btn soft" data-go="settings">Налаштування</button></div></div>`;
}

let tab = 'words';
const TABS = [['words','Словник'],['wordCats','Категорії слів'],['gramCats','Граматичні категорії'],['rules','Граматичні правила'],['lessons','Уроки'],['exercises','Вправи'],['quests','Квести']];
const LATER = {lessons: 'Етап 2: створення уроків, цілі, посилання на граматику й слова, порядок.', exercises: 'Етап 3: тест, переклад слова/речення, пропуски, конструктор речень, власні типи.', quests: 'Етап 3: назва, цілі, умови виконання, нагороди та XP.'};
function content(h) {
  h.innerHTML = `<h1>Редактор контенту</h1><p class="sub">Тут ви самостійно створюєте весь зміст курсу Sitono.</p>
    <div class="tabs">${TABS.map(([k, n]) => `<button data-t="${k}">${n}</button>`).join('')}</div><div id="ed"></div>`;
  const draw = () => {
    h.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    const ed = $('#ed', h);
    if (ENT[tab]) editor(ed, tab); else ed.innerHTML = `<div class="card empty">Буде реалізовано пізніше.<br>${LATER[tab]}</div>`;
  };
  h.querySelector('.tabs').onclick = e => { if (e.target.dataset.t) { tab = e.target.dataset.t; draw(); } };
  draw();
}

function settings(h) {
  h.innerHTML = `<h1>Налаштування</h1><div class="card" style="margin-top:14px;max-width:560px"><label><b>Ваше ім’я (для привітання)</b></label><input id="nm" value="${esc(db.name)}">
    <div class="row"><button class="btn" id="sn">Зберегти</button><span id="ok" style="align-self:center;color:var(--gd)"></span></div></div>
    <div class="card" style="margin-top:14px;max-width:560px"><b>Резервна копія та перенесення</b><p class="sub">Дані зберігаються в цьому браузері. Регулярно робіть експорт JSON — це і резервна копія, і спосіб перенести контент.</p>
    <div class="row"><button class="btn" id="ex">Експорт JSON</button><button class="btn soft" id="im">Імпорт JSON</button><input id="fi" type="file" accept=".json,application/json" hidden></div></div>`;
  $('#sn', h).onclick = () => { db.name = $('#nm', h).value.trim(); persist(); $('#ok', h).textContent = '✔ Збережено'; };
  $('#ex', h).onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 2)], {type: 'application/json'}));
    a.download = `sitolingo-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(a.href);
  };
  $('#im', h).onclick = () => $('#fi', h).click();
  $('#fi', h).onchange = e => {
    const file = e.target.files[0]; if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const d = JSON.parse(rd.result);
        if (!d || typeof d !== 'object' || Array.isArray(d)) throw 0;
        if (!confirm('Замінити всі поточні дані даними з файлу?')) return;
        db = {...blank(), ...d};
        db.nid = Math.max(db.nid || 1, 1 + Math.max(0, ...['words','wordCats','gramCats','rules','lessons','exercises','quests'].flatMap(k => (db[k] || []).map(r => r.id || 0))));
        persist(); show('settings'); alert('Імпорт завершено.');
      } catch (err) { alert('Не вдалося прочитати файл JSON.'); }
    };
    rd.readAsText(file);
  };
}

/* ---------- Навігація ---------- */
const SECTIONS = [
  ['home','Головна','🏠',home],
  ['learning','Навчання','🎓',ph('Навчання','Етап 3','Тут ви проходитимете створені вами уроки та вправи.')],
  ['dictionary','Словник','📖',ph('Словник','Етап 2','Перегляд, пошук і фільтри словника. Додавати слова вже можна у Редакторі контенту.')],
  ['grammar','Граматика','🧩',ph('Граматика','Етап 2','Перегляд граматичних правил за категоріями. Створюйте їх у Редакторі контенту.')],
  ['lessons','Уроки','📚',ph('Уроки','Етап 2','Список уроків і їх порядок. Редактор уроків з’явиться на Етапі 2.')],
  ['exercises','Вправи','✏️',ph('Вправи','Етап 3','Редактор і тренування вправ: тести, переклад, пропуски, конструктор речень.')],
  ['quests','Квести','🏆',ph('Квести','Етап 3','Ваші власні квести з умовами виконання та нагородами.')],
  ['statistics','Статистика','📊',ph('Статистика','Етап 4','XP, прогрес за уроками та динаміка навчання.')],
  ['content','Редактор контенту','🛠️',content],
  ['settings','Налаштування','⚙️',settings]
];
function show(key) {
  $('nav').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.go === key));
  SECTIONS.find(s => s[0] === key)[3]($('#view'));
}
$('nav').innerHTML = SECTIONS.map(([k, n, i]) => `<button data-go="${k}">${i}&nbsp; ${n}</button>`).join('');
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) show(b.dataset.go); });
show('home');
