'use strict';
/* =====================================================================
   Sitołingo — локальний каркас для створення й вивчення власної мови.
   Розділи файлу: 1 Утиліти · 2 Сховище · 3 Автентифікація · 4 Опис контенту
   5 Редактор · 6 Проходження уроків · 7 Екрани · 8 Навігація та запуск
   Застосунок не містить жодного мовного контенту — його створює адміністратор.
   ===================================================================== */

/* ---------- 1. Утиліти ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const cmp = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'uk');
const byPos = (a, b) => (a.position - b.position) || cmp(a.title, b.title);
const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);
const norm = s => String(s).trim().replace(/\s+/g, ' ').toLowerCase();

/* ---------- 2. Сховище (localStorage) ---------- */
const KEY = 'sitolingo.v2', SES = 'sitolingo.session';
const CONTENT = ['words', 'wordCats', 'gramCats', 'rules', 'lessons', 'exercises', 'quests'];
const blank = () => ({...Object.fromEntries(CONTENT.map(k => [k, []])), users: [], nid: 1});
class Store {
  static load() { try { return {...blank(), ...JSON.parse(localStorage.getItem(KEY))}; } catch (e) { return blank(); } }
  static save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { alert('Не вдалося зберегти дані в браузері. Зробіть експорт JSON у Налаштуваннях.'); } }
  static fixIds() { db.nid = 1 + Math.max(0, db.nid - 1, ...CONTENT.concat('users').flatMap(k => db[k].map(r => r.id || 0))); }
}
let db = Store.load(), me = null;
const persist = () => Store.save();

/* ---------- 3. Автентифікація (локальна; не є захистом від зловмисника) ---------- */
class Auth {
  static async hash(s) {
    try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('sito:' + s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
    catch (e) { let h = 5381; for (const c of 'sito:' + s) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return 'x' + h; }
  }
  static async register(name, pw, role) {
    name = name.trim();
    if (name.length < 2 || pw.length < 4) throw 'Ім’я — від 2 символів, пароль — від 4.';
    if (db.users.some(u => norm(u.name) === norm(name))) throw 'Користувач з таким ім’ям уже є.';
    const u = {id: db.nid++, name, hash: await Auth.hash(pw), role: role || (db.users.length ? 'learner' : 'admin'), xp: 0, done: {}, right: 0, total: 0};
    db.users.push(u); persist(); return u;
  }
  static async login(name, pw) {
    const u = db.users.find(u => norm(u.name) === norm(name));
    if (!u || u.hash !== await Auth.hash(pw)) throw 'Невірне ім’я або пароль.';
    return u;
  }
  static enter(u) { me = u; localStorage.setItem(SES, u.id); start(); }
}

function authScreen(mode) {            // mode: 'onboard0' | 'onboard1' | 'admin' | 'login' | 'register'
  const v = $('#view'); document.body.classList.add('auth');
  const dots = n => `<div class="dots">${[0, 1, 2].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</div>`;
  const form = (title, btn, extra = '') => `<div class="card authbox"><h1>${title}</h1>${extra}<label>Ім’я</label><input id="an" autocomplete="username"><label>Пароль</label><input id="ap" type="password" autocomplete="current-password"><p id="ae" class="bad"></p><button class="btn" id="go" style="width:100%">${btn}</button></div>`;
  if (mode === 'onboard0') v.innerHTML = `<div class="card authbox">${dots(0)}<h1>Ласкаво просимо до Sitołingo</h1><p class="sub">Це платформа для вивчення вашої власної мови Sitono. Вона не містить готового курсу — увесь зміст створюєте ви.</p><button class="btn" data-ob="onboard1">Далі</button></div>`;
  else if (mode === 'onboard1') v.innerHTML = `<div class="card authbox">${dots(1)}<h1>Як це працює</h1><p class="sub">У Редакторі контенту ви додаєте слова, граматику, уроки, вправи й квести. Учні проходять уроки та отримують XP. Дані зберігаються у вашому браузері.</p><button class="btn" data-ob="admin">Далі</button></div>`;
  else v.innerHTML = form(mode === 'admin' ? 'Створіть акаунт творця' : mode === 'login' ? 'Вхід' : 'Акаунт учня', mode === 'login' ? 'Увійти' : 'Створити акаунт',
      (mode === 'admin' ? dots(2) + '<p class="sub">Перший акаунт стає адміністратором курсу.</p>' : '')) +
    (mode === 'login' ? '<div class="authbox"><button class="link" data-ob="register">Створити акаунт учня</button></div>' : mode === 'register' ? '<div class="authbox"><button class="link" data-ob="login">← До входу</button></div>' : '');
  const go = $('#go'); if (!go) return;
  go.onclick = async () => {
    try { const n = $('#an').value, p = $('#ap').value; Auth.enter(mode === 'login' ? await Auth.login(n, p) : await Auth.register(n, p)); }
    catch (e) { $('#ae').textContent = typeof e === 'string' ? e : 'Сталася помилка.'; }
  };
}

/* ---------- 4. Опис типів контенту ---------- */
const F = (k, l, t = 'text', o = {}) => ({k, l, t, ...o});
const N5 = [1, 2, 3, 4, 5].map(n => [n, n]);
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
    cols:['title','position'], fields:[F('title','Назва категорії','text',{req:1,h:'Назва'}), F('description','Опис','area'), F('position','Порядок (менше — вище)','int',{h:'Порядок'})]},
  rules: {title:'правило', sort:byPos, search:['title','explanation','examples','exceptions','notes'], filter:'catId',
    cols:['title','catId','difficulty'], fields:[
      F('title','Назва правила','text',{req:1,h:'Правило'}), F('catId','Категорія','fk',{fk:'gramCats',lab:'title',h:'Категорія'}),
      F('explanation','Пояснення','area',{rows:5}), F('examples','Приклади (кожен з нового рядка)','area',{rows:4}),
      F('exceptions','Винятки','area'), F('notes','Примітки','area'),
      F('difficulty','Складність (1–5)','select',{num:1,ch:N5,h:'Склад.'}), F('position','Порядок','int')]},
  lessons: {title:'урок', sort:byPos, search:['title','description','objectives'],
    cols:['title','difficulty','xp','position'], fields:[
      F('title','Назва уроку','text',{req:1,h:'Урок'}), F('description','Опис','area'), F('objectives','Цілі навчання (кожна з нового рядка)','area'),
      F('wordIds','Слова уроку (зі словника)','multi',{fk:'words',lab:'word'}), F('ruleIds','Граматичні правила уроку','multi',{fk:'rules',lab:'title'}),
      F('difficulty','Складність (1–5)','select',{num:1,ch:N5,h:'Склад.'}), F('xp','Нагорода XP','int',{d:10,h:'XP'}),
      F('position','Порядок уроку','int',{h:'Порядок',hint:'Менше число — раніше. Уроки впорядковуються за цим числом.'})]},
  exercises: {title:'вправу', sort:(a,b)=>(a.lessonId-b.lessonId)||byPos(a,b), search:['question','correct','alts'], filter:'lessonId',
    cols:['question','lessonId','type','position'], fields:[
      F('lessonId','Урок','fk',{fk:'lessons',lab:'title',req:1,h:'Урок'}),
      F('type','Тип вправи','select',{h:'Тип',ch:[['choice','Тест (вибір відповіді)'],['word','Переклад слова'],['sentence','Переклад речення'],['blank','Пропуск у реченні'],['construct','Складання речення'],['custom','Власний тип (текстова відповідь)']]}),
      F('question','Питання / завдання','area',{req:1,h:'Питання'}),
      F('correct','Правильна відповідь','text',{req:1}), F('alts','Інші прийнятні відповіді (кожна з нового рядка)','area'),
      F('options','Варіанти (по одному в рядку)','area',{rows:4,hint:'Для тесту — варіанти відповіді; для складання речення — слова/частини.'}),
      F('hint','Підказка'), F('explanation','Пояснення після відповіді','area'), F('position','Порядок у уроці','int',{h:'№'})]},
  quests: {title:'квест', sort:(a,b)=>cmp(a.title,b.title), search:['title','description','objectives'],
    cols:['title','xp'], fields:[
      F('title','Назва квесту','text',{req:1,h:'Квест'}), F('description','Опис','area'), F('objectives','Цілі (кожна з нового рядка)','area'),
      F('condition','Умова виконання','area'), F('reward','Нагорода'), F('xp','XP','int',{h:'XP'})]}
};
const fkLabel = (f, id) => (db[f.fk].find(r => r.id === id) || {})[f.lab] || '';
const disp = (S, k, r) => { const f = S.fields.find(f => f.k === k); return f.t === 'fk' ? fkLabel(f, r[k]) : f.ch ? (f.ch.find(c => c[0] == r[k]) || [])[1] ?? '' : r[k]; };

/* ---------- 5. Універсальний редактор (адміністрування) ---------- */
function editor(host, key) {
  const S = ENT[key], st = {id: null}, multi = {}, mmap = {};
  host.innerHTML = `<div class="split"><section class="card"><div class="bar"><input id="q" placeholder="Пошук…">${S.filter ? '<select id="flt"></select>' : ''}</div>
    <div class="tw"><table><thead><tr>${S.cols.map(k => { const f = S.fields.find(f => f.k === k); return `<th>${esc(f.h || f.l)}</th>`; }).join('')}</tr></thead><tbody></tbody></table></div>
    <div class="foot"><span id="cnt"></span><button class="btn soft" id="new">+ Нове: ${esc(S.title)}</button></div></section>
    <section class="card form"><h3 id="ft"></h3><div id="fields"></div><div class="acts"><button class="btn" id="sv">Зберегти</button><button class="btn danger" id="del">Видалити</button><span id="st"></span></div></section></div>`;
  const $q = $('#q', host), $f = $('#flt', host), tb = $('tbody', host);
  const opts = (f, first) => `<option value="">${first}</option>` + db[f.fk].slice().sort((a,b)=>cmp(a[f.lab],b[f.lab])).map(r => `<option value="${r.id}">${esc(r[f.lab])}</option>`).join('');
  if ($f) $f.innerHTML = opts(S.fields.find(f => f.k === S.filter), 'Усі');
  // Поле зв’язків «багато до багатьох»: чіпси + пошук по datalist (витримує тисячі слів)
  const mhtml = f => {
    const m = mmap[f.k] = {};
    db[f.fk].slice().sort((a, b) => cmp(a[f.lab], b[f.lab])).forEach(r => { let l = r[f.lab] || '#' + r.id; if (m[l]) l += ` (#${r.id})`; m[l] = r.id; });
    return `<div class="chips" id="f_${f.k}"></div><input id="m_${f.k}" list="dl_${f.k}" placeholder="Почніть вводити для пошуку…" autocomplete="off"><datalist id="dl_${f.k}">${Object.keys(m).map(l => `<option value="${esc(l)}">`).join('')}</datalist>`;
  };
  const chips = f => { $('#f_' + f.k, host).innerHTML = multi[f.k].map(id => { const r = db[f.fk].find(x => x.id === id); return r ? `<span class="chip" data-rm="${id}">${esc(r[f.lab])} ×</span>` : ''; }).join(''); };

  const drawList = () => {
    const q = $q.value.trim().toLowerCase(), fv = $f ? $f.value : '';
    const rows = db[key].filter(r => (!fv || String(r[S.filter]) === fv) && (!q || S.search.some(k => String(r[k] ?? '').toLowerCase().includes(q)))).sort(S.sort);
    tb.innerHTML = rows.map(r => `<tr data-id="${r.id}" class="${r.id === st.id ? 'sel' : ''}">${S.cols.map(k => `<td>${esc(disp(S, k, r))}</td>`).join('')}</tr>`).join('');
    $('#cnt', host).textContent = 'Записів: ' + rows.length;
  };
  const drawForm = () => {
    const r = db[key].find(x => x.id === st.id) || {};
    $('#ft', host).textContent = (st.id ? 'Редагування: ' : 'Нове: ') + S.title;
    $('#fields', host).innerHTML = S.fields.map(f => {
      const v = r[f.k] ?? f.d ?? (f.t === 'int' ? 0 : f.ch ? f.ch[0][0] : '');
      let c;
      if (f.t === 'multi') c = mhtml(f);
      else if (f.t === 'area') c = `<textarea id="f_${f.k}" rows="${f.rows || 3}">${esc(v)}</textarea>`;
      else if (f.ch) c = `<select id="f_${f.k}">${f.ch.map(([val, l]) => `<option value="${val}"${val == v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
      else if (f.t === 'fk') c = `<select id="f_${f.k}">${opts(f, '— не вибрано —')}</select>`;
      else {
        c = `<input id="f_${f.k}" type="${f.t === 'int' ? 'number' : 'text'}" value="${esc(v)}"${f.t === 'combo' ? ` list="dl_${f.k}"` : ''}>`;
        if (f.t === 'combo') c += `<datalist id="dl_${f.k}">${[...new Set(db[key].map(x => x[f.k]).filter(Boolean))].map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
      }
      return `<label>${esc(f.l)}${f.req ? ' *' : ''}</label>${c}${f.hint ? `<small>${esc(f.hint)}</small>` : ''}`;
    }).join('');
    S.fields.filter(f => f.t === 'fk').forEach(f => { $('#f_' + f.k, host).value = r[f.k] ?? ''; });
    S.fields.filter(f => f.t === 'multi').forEach(f => {
      multi[f.k] = [...(r[f.k] || [])]; chips(f);
      const inp = $('#m_' + f.k, host);
      inp.onchange = () => { const id = mmap[f.k][inp.value]; if (id && !multi[f.k].includes(id)) { multi[f.k].push(id); chips(f); } inp.value = ''; };
      $('#f_' + f.k, host).onclick = e => { const c = e.target.closest('[data-rm]'); if (c) { multi[f.k] = multi[f.k].filter(i => i !== +c.dataset.rm); chips(f); } };
    });
    $('#del', host).disabled = !st.id; $('#st', host).textContent = '';
  };
  $q.oninput = drawList; if ($f) $f.onchange = drawList;
  tb.onclick = e => { const tr = e.target.closest('tr'); if (tr) { st.id = +tr.dataset.id; drawForm(); drawList(); } };
  $('#new', host).onclick = () => { st.id = null; drawForm(); drawList(); };
  $('#sv', host).onclick = () => {
    const o = {};
    for (const f of S.fields) {
      if (f.t === 'multi') { o[f.k] = multi[f.k].slice(); continue; }
      let v = $('#f_' + f.k, host).value.trim();
      if (f.req && !v) return alert(`Заповніть обов’язкове поле «${f.l}».`);
      if (f.t === 'int' || f.num) { v = Number(v); if (isNaN(v)) return alert(`Поле «${f.l}» має бути числом.`); }
      if (f.t === 'fk') v = v ? +v : null;
      o[f.k] = v;
    }
    const u = S.unique;
    if (u && db[key].some(x => x.id !== st.id && norm(x[u]) === norm(o[u]))) return alert('Запис з такою назвою вже існує.');
    if (st.id) Object.assign(db[key].find(x => x.id === st.id), o); else { st.id = db.nid++; db[key].push({id: st.id, ...o}); }
    persist(); drawList(); drawForm(); $('#st', host).textContent = '✔ Збережено';
  };
  $('#del', host).onclick = () => {
    if (!st.id || !confirm('Видалити цей запис? Дію не можна скасувати.')) return;
    db[key] = db[key].filter(x => x.id !== st.id);
    Object.entries(ENT).forEach(([k2, E]) => E.fields.filter(f => f.fk === key).forEach(f => db[k2].forEach(r => { if (r[f.k] === st.id) r[f.k] = null; })));
    Object.entries(ENT).forEach(([k2, E]) => E.fields.filter(f => f.t === 'multi' && f.fk === key).forEach(f => db[k2].forEach(r => { r[f.k] = (r[f.k] || []).filter(i => i !== st.id); })));
    if (key === 'lessons') db.exercises = db.exercises.filter(e => e.lessonId);   // вправи видаленого уроку видаляються
    st.id = null; persist(); drawList(); drawForm();
  };
  drawList(); drawForm();
}

/* ---------- 6. Проходження уроків ---------- */
function play(h, lid) {
  const L = db.lessons.find(x => x.id === lid), ex = db.exercises.filter(e => e.lessonId === lid).sort(byPos);
  let i = 0, right = 0, done = false, sel = '', built = [];
  const render = () => {
    if (i >= ex.length) return finish();
    const e = ex[i], opts = lines(e.options); done = false; sel = ''; built = [];
    h.innerHTML = `<div class="card play"><div class="prog"><i style="width:${i / ex.length * 100}%"></i></div><small>${esc(L.title)} · ${i + 1}/${ex.length}</small>
      <h2>${esc(e.question).replace(/\n/g, '<br>')}</h2><div id="ans"></div>${e.hint ? `<details><summary>Підказка</summary>${esc(e.hint)}</details>` : ''}<div id="fb"></div>
      <div class="row"><button class="btn" id="ck">Перевірити</button><button class="btn soft" data-go="learning">Вийти</button></div></div>`;
    const ans = $('#ans', h);
    if (e.type === 'choice') ans.innerHTML = opts.map(o => `<button class="opt" data-o="${esc(o)}">${esc(o)}</button>`).join('');
    else if (e.type === 'construct') drawTiles(); else { ans.innerHTML = '<input id="ti" placeholder="Ваша відповідь" autocomplete="off">'; $('#ti', h).focus(); }
    ans.onclick = ev => {
      if (done) return; const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.o !== undefined) { sel = b.dataset.o; ans.querySelectorAll('.opt').forEach(x => x.classList.toggle('on', x === b)); }
      else if (b.dataset.a !== undefined) { built.push(+b.dataset.a); drawTiles(); }
      else if (b.dataset.b !== undefined) { built.splice(built.indexOf(+b.dataset.b), 1); drawTiles(); }
    };
    function drawTiles() {
      ans.innerHTML = `<div class="built">${built.map(j => `<button class="tile" data-b="${j}">${esc(opts[j])}</button>`).join('') || '<small>Натискайте слова, щоб скласти відповідь</small>'}</div>` +
        opts.map((o, j) => built.includes(j) ? '' : `<button class="tile" data-a="${j}">${esc(o)}</button>`).join('');
    }
    $('#ck', h).onclick = () => {
      if (done) { i++; return render(); }
      const a = e.type === 'choice' ? sel : e.type === 'construct' ? built.map(j => opts[j]).join(' ') : $('#ti', h).value;
      if (!a.trim()) return;
      done = true; const ok = [e.correct, ...lines(e.alts)].some(c => norm(c) === norm(a)); if (ok) right++;
      $('#fb', h).innerHTML = (ok ? '<p class="ok">✔ Правильно!</p>' : `<p class="bad">✘ Правильна відповідь: ${esc(e.correct)}</p>`) + (e.explanation ? `<p>${esc(e.explanation)}</p>` : '');
      $('#ck', h).textContent = i + 1 < ex.length ? 'Далі' : 'Завершити';
    };
  };
  const finish = () => {
    const xp = Math.round((L.xp || 0) * right / ex.length), gain = Math.max(0, xp - (me.done[lid] || 0));
    me.xp += gain; me.done[lid] = Math.max(me.done[lid] || 0, xp); me.right += right; me.total += ex.length; persist();
    h.innerHTML = `<div class="card play"><h1>Урок завершено!</h1><p>Правильних відповідей: <b>${right} з ${ex.length}</b></p><p class="ok">+${gain} XP</p><div class="row"><button class="btn" data-go="learning">До списку уроків</button></div></div>`;
  };
  render();
}

/* ---------- 7. Екрани ---------- */
function browse(h, key, title, sub) {
  const S = ENT[key];
  h.innerHTML = `<h1>${title}</h1><p class="sub">${sub}</p><input id="q" placeholder="Пошук…"><div id="lst"></div>`;
  const draw = () => {
    const q = $('#q', h).value.trim().toLowerCase();
    const rows = db[key].filter(r => !q || S.search.some(k => String(r[k] ?? '').toLowerCase().includes(q))).sort(S.sort);
    $('#lst', h).innerHTML = rows.length ? rows.map(r => `<div class="card item">${S.fields.map((f, i) => {
      const v = disp(S, f.k, r); if (v === '' || v == null || (f.t === 'int' && !v)) return '';
      return i ? `<p><b>${esc(f.l)}:</b> ${esc(v).replace(/\n/g, '<br>')}</p>` : `<h3>${esc(v)}</h3>`; }).join('')}</div>`).join('') : '<div class="card empty">Поки що порожньо.</div>';
  };
  $('#q', h).oninput = draw; draw();
}

const refs = l => {   // слова й правила, прив’язані до уроку
  const w = (l.wordIds || []).map(id => db.words.find(x => x.id === id)).filter(Boolean), g = (l.ruleIds || []).map(id => db.rules.find(x => x.id === id)).filter(Boolean);
  if (!w.length && !g.length) return '';
  return `<details><summary>Матеріали уроку</summary>${w.length ? `<p><b>Слова:</b> ${w.map(x => esc(x.word + (x.translation ? ' — ' + x.translation : ''))).join('; ')}</p>` : ''}${g.map(x => `<p><b>${esc(x.title)}</b><br>${esc(x.explanation).replace(/\n/g, '<br>')}</p>`).join('')}</details>`;
};
function learning(h) {
  const ls = db.lessons.slice().sort(byPos), cnt = id => db.exercises.filter(e => e.lessonId === id).length;
  h.innerHTML = `<h1>Навчання</h1><p class="sub">Проходьте уроки та заробляйте XP.</p>` + (ls.length ? ls.map(l => `<div class="card item"><h3>${esc(l.title)} ${l.id in me.done ? '<span class="badge">✔ пройдено</span>' : ''}</h3>
    ${l.description ? `<p>${esc(l.description)}</p>` : ''}${l.objectives ? `<p><b>Цілі:</b> ${lines(l.objectives).map(esc).join('; ')}</p>` : ''}
    ${refs(l)}<p class="sub">Складність: ${l.difficulty} · Вправ: ${cnt(l.id)} · Нагорода: ${l.xp} XP</p>
    <button class="btn" data-play="${l.id}"${cnt(l.id) ? '' : ' disabled'}>${cnt(l.id) ? (l.id in me.done ? 'Повторити' : 'Почати') : 'Немає вправ'}</button></div>`).join('')
    : `<div class="card empty">Уроків ще немає.${me.role === 'admin' ? '<br><br><button class="btn" data-go="lessons">Створити урок</button>' : ''}</div>`);
}

function home(h) {
  const acc = me.total ? Math.round(me.right / me.total * 100) + '%' : '—', n = db.lessons.length;
  const stats = [[me.xp, 'Зароблено XP'], [`${Object.keys(me.done).length} / ${n}`, 'Пройдено уроків'], [acc, 'Точність'], [db.words.length, 'Слів у словнику'], [db.rules.length, 'Граматичних правил'], [db.exercises.length, 'Вправ']];
  const empty = !db.words.length && !db.rules.length && !n;
  h.innerHTML = `<h1>Вітаємо, ${esc(me.name)}!</h1><p class="sub">Ваша персональна платформа для створення та вивчення мови Sitono.</p>
    <div class="stats">${stats.map(([v, l]) => `<div class="card stat"><b>${v}</b><span>${l}</span></div>`).join('')}</div>
    <div class="card"><h3 style="margin-top:0">${me.role === 'admin' ? 'З чого почати' : 'Далі'}</h3><p class="sub">${empty ? (me.role === 'admin' ? 'Курс поки порожній — і це правильно: весь зміст створюєте ви. Додайте слова й граматику, потім створіть урок і вправи до нього.' : 'Автор курсу ще не додав уроки.') : 'Продовжуйте навчання або наповнюйте курс.'}</p>
    <div class="row"><button class="btn" data-go="learning">До навчання</button>${me.role === 'admin' ? '<button class="btn soft" data-go="content">Редактор контенту</button>' : ''}</div></div>`;
}

let tab = 'words';
const TABS = [['words','Словник'],['wordCats','Категорії слів'],['gramCats','Граматичні категорії'],['rules','Граматичні правила'],['lessons','Уроки'],['exercises','Вправи'],['quests','Квести']];
function content(h) {
  h.innerHTML = `<h1>Редактор контенту</h1><p class="sub">Тут ви самостійно створюєте весь зміст курсу Sitono.</p>
    <div class="tabs">${TABS.map(([k, n]) => `<button data-t="${k}">${n}</button>`).join('')}</div><div id="ed"></div>`;
  const draw = () => { h.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab)); editor($('#ed', h), tab); };
  h.querySelector('.tabs').onclick = e => { if (e.target.dataset.t) { tab = e.target.dataset.t; draw(); } };
  draw();
}

function statistics(h) {
  const rows = [['XP', me.xp], ['Пройдено уроків', Object.keys(me.done).length], ['Правильних відповідей', me.right], ['Усього відповідей', me.total]];
  h.innerHTML = `<h1>Статистика</h1><div class="stats">${rows.map(([l, v]) => `<div class="card stat"><b>${v}</b><span>${l}</span></div>`).join('')}</div>` +
    (me.role === 'admin' ? `<div class="card"><b>Контент курсу</b><p class="sub">${CONTENT.map(k => `${TABS.find(t => t[0] === k)[1]}: ${db[k].length}`).join(' · ')}</p><p class="sub">Користувачів: ${db.users.length}</p></div>` : '');
}

function users(h) {   // адміністрування акаунтів
  const admins = () => db.users.filter(u => u.role === 'admin').length;
  h.innerHTML = `<h1>Користувачі</h1><p class="sub">Керуйте акаунтами та прогресом учнів.</p><div class="card"><div class="tw"><table><thead><tr><th>Ім’я</th><th>Роль</th><th>XP</th><th>Уроків</th><th></th></tr></thead><tbody>${db.users.map(u => `<tr data-u="${u.id}"><td>${esc(u.name)}${u.id === me.id ? ' (ви)' : ''}</td><td>${u.role === 'admin' ? 'адміністратор' : 'учень'}</td><td>${u.xp}</td><td>${Object.keys(u.done).length}</td>
    <td class="uact"><button class="btn soft" data-ua="role">Роль</button><button class="btn soft" data-ua="pw">Пароль</button><button class="btn soft" data-ua="reset">Скинути прогрес</button><button class="btn danger" data-ua="del">Видалити</button></td></tr>`).join('')}</tbody></table></div></div>
    <div class="card" style="margin-top:14px;max-width:560px"><b>Додати користувача</b><label>Ім’я</label><input id="nn"><label>Пароль</label><input id="np" type="password"><label>Роль</label><select id="nr"><option value="learner">Учень</option><option value="admin">Адміністратор</option></select><div class="row"><button class="btn" id="na">Додати</button></div></div>`;
  $('#na', h).onclick = async () => { try { await Auth.register($('#nn', h).value, $('#np', h).value, $('#nr', h).value); users(h); } catch (e) { alert(typeof e === 'string' ? e : 'Сталася помилка.'); } };
  $('tbody', h).onclick = async e => {
    const b = e.target.closest('[data-ua]'); if (!b) return;
    const u = db.users.find(x => x.id === +b.closest('tr').dataset.u), a = b.dataset.ua, lastAdmin = u.role === 'admin' && admins() < 2;
    if (a === 'role') { if (lastAdmin) return alert('Має лишитися хоча б один адміністратор.'); u.role = u.role === 'admin' ? 'learner' : 'admin'; persist(); if (u.id === me.id) return start(); }
    else if (a === 'pw') { const p = prompt(`Новий пароль для «${u.name}» (від 4 символів):`); if (p === null) return; if (p.length < 4) return alert('Пароль закороткий.'); u.hash = await Auth.hash(p); persist(); alert('Пароль змінено.'); }
    else if (a === 'reset') { if (!confirm(`Скинути прогрес користувача «${u.name}»?`)) return; Object.assign(u, {xp: 0, done: {}, right: 0, total: 0}); persist(); }
    else if (a === 'del') {
      if (u.id === me.id) return alert('Не можна видалити власний акаунт.');
      if (lastAdmin) return alert('Має лишитися хоча б один адміністратор.');
      if (!confirm(`Видалити акаунт «${u.name}»?`)) return; db.users = db.users.filter(x => x !== u); persist();
    }
    users(h);
  };
}

function settings(h) {
  const adm = me.role === 'admin';
  h.innerHTML = `<h1>Налаштування</h1><div class="card" style="margin-top:14px;max-width:560px"><b>${esc(me.name)}</b> <span class="badge">${adm ? 'адміністратор' : 'учень'}</span><div class="row"><button class="btn soft" data-act="logout">Вийти з акаунта</button></div></div>` +
    (adm ? `<div class="card" style="margin-top:14px;max-width:560px"><b>Резервна копія та перенесення контенту</b><p class="sub">Дані зберігаються в цьому браузері. Експорт JSON — це резервна копія вашого курсу (без акаунтів); імпорт замінює поточний контент.</p>
    <div class="row"><button class="btn" id="ex">Експорт JSON</button><button class="btn soft" id="im">Імпорт JSON</button><input id="fi" type="file" accept=".json,application/json" hidden></div></div>` : '');
  if (!adm) return;
  $('#ex', h).onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(Object.fromEntries(CONTENT.map(k => [k, db[k]])), null, 2)], {type: 'application/json'}));
    a.download = `sitolingo-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(a.href);
  };
  $('#im', h).onclick = () => $('#fi', h).click();
  $('#fi', h).onchange = e => {
    const file = e.target.files[0]; if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const d = JSON.parse(rd.result); if (!d || typeof d !== 'object' || Array.isArray(d)) throw 0;
        if (!confirm('Замінити весь поточний контент даними з файлу?')) return;
        CONTENT.forEach(k => { db[k] = Array.isArray(d[k]) ? d[k] : []; });
        Store.fixIds(); persist(); show('settings'); alert('Імпорт завершено.');
      } catch (err) { alert('Не вдалося прочитати файл JSON.'); }
    };
    rd.readAsText(file);
  };
}

/* ---------- 8. Навігація та запуск ---------- */
const tabTo = (t) => h => { tab = t; content(h); };
const SECTIONS = [   // [ключ, назва, іконка, екран, лише для адміністратора]
  ['home','Головна','🏠',home], ['learning','Навчання','🎓',learning],
  ['dictionary','Словник','📖',h => browse(h, 'words', 'Словник', 'Усі слова мови Sitono.')],
  ['grammar','Граматика','🧩',h => browse(h, 'rules', 'Граматика', 'Правила, пояснення, приклади та винятки.')],
  ['lessons','Уроки','📚',tabTo('lessons'),1], ['exercises','Вправи','✏️',tabTo('exercises'),1],
  ['quests','Квести','🏆',h => browse(h, 'quests', 'Квести', 'Завдання та нагороди.')],
  ['statistics','Статистика','📊',statistics], ['content','Редактор контенту','🛠️',content,1], ['users','Користувачі','👥',users,1], ['settings','Налаштування','⚙️',settings]
];
const allowed = () => SECTIONS.filter(s => !s[4] || me.role === 'admin');
function show(key) {
  const s = allowed().find(s => s[0] === key) || SECTIONS[0];
  $('nav').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.go === s[0]));
  s[3]($('#view')); $('#view').scrollTop = 0;
}
function start() {
  document.body.classList.remove('auth');
  $('nav').innerHTML = allowed().map(([k, n, i]) => `<button data-go="${k}">${i}&nbsp; ${n}</button>`).join('');
  $('#who').innerHTML = `${esc(me.name)} · ${me.role === 'admin' ? 'адміністратор' : 'учень'}<button class="btn soft" data-act="logout">Вийти</button>`;
  show('home');
}
function boot() {
  me = db.users.find(u => u.id == localStorage.getItem(SES)) || null;
  if (me) start(); else authScreen(db.users.length ? 'login' : 'onboard0');
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-go],[data-play],[data-ob],[data-act]'); if (!t) return;
  if (t.dataset.go) show(t.dataset.go);
  else if (t.dataset.play) { const v = $('#view'); play(v, +t.dataset.play); }
  else if (t.dataset.ob) authScreen(t.dataset.ob);
  else if (t.dataset.act === 'logout') { localStorage.removeItem(SES); me = null; boot(); }
});
boot();
