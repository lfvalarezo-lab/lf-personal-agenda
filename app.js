import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let tasks = [];
let channel = null;
let session = null;
let view = 'agenda';
const pendingDeletes = new Map();   // id -> temporizador (se borran tras 5 s si no hay "Deshacer")
let showAllDone = false;

const CACHE_KEY = 'agenda-cache';
const SVG_CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4 4 9-9.5"/></svg>';
const SVG_ALERT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7v6M12 17h.01"/></svg>';

// =====================================================================
// Sesión
// =====================================================================

async function init() {
  const { data } = await db.auth.getSession();
  showView(data.session);
  db.auth.onAuthStateChange((_event, s) => showView(s));
}

function showView(s) {
  const changed = (s?.user?.id || null) !== (session?.user?.id || null);
  session = s;
  $('login-view').hidden = !!s;
  $('app-view').hidden = !s;
  if (s) {
    if (!changed) return;
    const email = s.user.email || '';
    document.querySelectorAll('[data-initials]').forEach((n) => (n.textContent = initials(email)));
    $('account-email').textContent = email;
    try { tasks = JSON.parse(localStorage.getItem(CACHE_KEY) || '[]'); } catch { tasks = []; }
    render();
    loadTasks();
    subscribe();
  } else {
    tasks = [];
    localStorage.removeItem(CACHE_KEY);
    if (channel) { db.removeChannel(channel); channel = null; }
    closeSheets();
  }
}

function initials(email) {
  const name = email.split('@')[0].replace(/[^a-zA-ZÀ-ÿ]/g, ' ').trim().split(/\s+/);
  return ((name[0]?.[0] || '') + (name[1]?.[0] || name[0]?.[1] || '')).toUpperCase() || '·';
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('login-error').hidden = true;
  $('password').parentElement.classList.remove('invalid');
  const btn = $('login-submit');
  btn.disabled = true;
  btn.textContent = 'Entrando…';
  const { error } = await db.auth.signInWithPassword({
    email: $('email').value.trim(),
    password: $('password').value,
  });
  btn.disabled = false;
  btn.textContent = 'Entrar';
  if (error) {
    $('login-error').textContent = navigator.onLine
      ? 'Correo o contraseña incorrectos. Inténtalo de nuevo.'
      : 'Sin conexión. Revisa tu internet e inténtalo de nuevo.';
    $('login-error').hidden = false;
    $('password').parentElement.classList.add('invalid');
  }
});

$('toggle-password').addEventListener('click', () => {
  const p = $('password');
  const show = p.type === 'password';
  p.type = show ? 'text' : 'password';
  $('toggle-password').setAttribute('aria-pressed', String(show));
  $('toggle-password').setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
});

// =====================================================================
// Datos (Supabase)
// =====================================================================

async function loadTasks() {
  const { data, error } = await db
    .from('tasks')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) {
    setOffline(true, navigator.onLine ? 'No se pudieron cargar las tareas. Mostrando lo último guardado.' : null);
    return;
  }
  setOffline(false);
  tasks = data;
  render();
}

async function addTask(title, due) {
  const row = due ? { title, due_date: due } : { title };
  const { data, error } = await db.from('tasks').insert(row).select().single();
  if (error) {
    $('new-task').value = title;
    setCaptureDue(due);
    return showError('No se pudo guardar la tarea', error);
  }
  upsertLocal(data, true);
}

async function setDone(task, done, { undo = true } = {}) {
  const done_at = done ? new Date().toISOString() : null;
  upsertLocal({ ...task, done, done_at });
  if (undo) {
    showToast(done ? 'Tarea completada' : 'Tarea pendiente de nuevo', {
      icon: done ? 'ok' : null,
      onUndo: () => setDone({ ...task, done, done_at }, !done, { undo: false }),
    });
  }
  const { error } = await db.from('tasks').update({ done, done_at }).eq('id', task.id);
  if (error) { showError('No se pudo actualizar', error); loadTasks(); }
}

async function updateTask(task, changes, what) {
  upsertLocal({ ...task, ...changes });
  const { error } = await db.from('tasks').update(changes).eq('id', task.id);
  if (error) { showError(`No se pudo ${what}`, error); loadTasks(); }
}

// Se quita al instante de la pantalla; se borra de verdad a los 5 s, salvo "Deshacer".
function deleteTask(task) {
  const timer = setTimeout(() => commitDelete(task.id), 5200);
  pendingDeletes.set(task.id, timer);
  render();
  showToast('Tarea eliminada', {
    icon: 'trash',
    onUndo: () => {
      clearTimeout(pendingDeletes.get(task.id));
      pendingDeletes.delete(task.id);
      render();
    },
  });
}

async function commitDelete(id) {
  if (!pendingDeletes.has(id)) return;
  pendingDeletes.delete(id);
  tasks = tasks.filter((t) => t.id !== id);
  saveCache();
  const { error } = await db.from('tasks').delete().eq('id', id);
  if (error) { showError('No se pudo borrar', error); loadTasks(); }
}

function flushDeletes() {
  for (const [id, timer] of pendingDeletes) { clearTimeout(timer); commitDelete(id); }
}

function upsertLocal(task, isNew = false) {
  const i = tasks.findIndex((t) => t.id === task.id);
  if (i >= 0) tasks[i] = task; else tasks.unshift(task);
  render(isNew ? task.id : null);
}

function saveCache() {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify(tasks)); } catch {}
}

// Sincronización entre dispositivos
function subscribe() {
  if (channel) return;
  channel = db
    .channel('tasks-changes')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, (payload) => {
      if (payload.eventType === 'DELETE') {
        tasks = tasks.filter((t) => t.id !== payload.old.id);
        render();
      } else {
        upsertLocal(payload.new);
      }
    })
    .subscribe();
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushDeletes();
  if (document.visibilityState === 'visible' && session) loadTasks();
});
window.addEventListener('pagehide', flushDeletes);

// Sin conexión (P8)
function setOffline(on, text) {
  $('offline').hidden = !on;
  if (on) $('offline-text').textContent = text || 'Sin conexión. Mostrando lo último guardado.';
}
window.addEventListener('offline', () => setOffline(true));
window.addEventListener('online', () => { if (session) loadTasks(); });
$('retry').addEventListener('click', loadTasks);

// =====================================================================
// Fechas
// =====================================================================

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const DIAS_L = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DAY = 86400000;

function parseDate(str) {                     // "2027-01-26" -> fecha local
  const [y, m, d] = str.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}
function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function today() {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}
function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
function dayOf(ts) { const d = new Date(ts); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function daysUntil(str) { return Math.round((parseDate(str) - today()) / DAY); }
function shortDate(d) {
  return `${d.getDate()} ${MESES[d.getMonth()]}` + (d.getFullYear() === today().getFullYear() ? '' : ` ${d.getFullYear()}`);
}
function plural(n, one, many) { return `${n} ${n === 1 ? one : many}`; }

function urgency(task) {
  if (task.done) return 'done';
  if (!task.due_date) return 'undated';
  const n = daysUntil(task.due_date);
  if (n < 0) return 'overdue';
  if (n <= 7) return 'soon';
  return 'later';
}

function dueMeta(task) {
  if (!task.due_date) return 'Sin fecha';
  const d = parseDate(task.due_date);
  const n = daysUntil(task.due_date);
  if (n < 0) return `${shortDate(d)} · hace ${plural(-n, 'día', 'días')}`;
  if (n === 0) return 'Hoy';
  if (n === 1) return 'Mañana';
  if (n <= 7) return `${DIAS[d.getDay()]} ${shortDate(d)} · en ${n} días`;
  return `${shortDate(d)} · en ${n} días`;
}

// ¿Se completó a tiempo? (P7)
function lateness(task) {
  if (!task.due_date || !task.done_at) return null;
  return Math.round((dayOf(task.done_at) - parseDate(task.due_date)) / DAY);
}

// =====================================================================
// Pantalla
// =====================================================================

function render(enteringId = null) {
  saveCache();
  const visible = tasks.filter((t) => !pendingDeletes.has(t.id));
  const pending = visible.filter((t) => !t.done).sort(byDueDate);
  const done = visible.filter((t) => t.done).sort((a, b) => (b.done_at || '').localeCompare(a.done_at || ''));

  // Resumen (P1)
  const overdue = pending.filter((t) => urgency(t) === 'overdue').length;
  const dueToday = pending.filter((t) => t.due_date && daysUntil(t.due_date) === 0).length;
  $('sum-overdue').textContent = overdue;
  $('sum-overdue-label').textContent = overdue === 1 ? 'Vencida' : 'Vencidas';
  $('sum-today').textContent = dueToday;
  $('sum-pending').textContent = pending.length;
  $('sum-overdue').classList.toggle('overdue', overdue > 0);
  $('sum-today').classList.toggle('soon', dueToday > 0);

  const monthStart = new Date(today().getFullYear(), today().getMonth(), 1);
  const doneMonth = done.filter((t) => t.done_at && new Date(t.done_at) >= monthStart);
  document.querySelector('[data-count="pending"]').textContent = pending.length || '';
  document.querySelector('[data-count="doneMonth"]').textContent = doneMonth.length || '';

  renderAgenda(pending, doneMonth.length, enteringId);
  renderTimeline($('timeline'), pending, false);
  renderTimeline($('mini-timeline'), pending, true);
  renderDone(done, doneMonth);

  const undated = pending.filter((t) => !t.due_date).length;
  $('undated-link').hidden = !undated;
  $('undated-link').textContent = undated === 1 ? '1 tarea sin fecha no aparece aquí' : `${undated} tareas sin fecha no aparecen aquí`;
  const dated = pending.length - undated;
  $('outlook-note-text').textContent = dated
    ? `${plural(dated, 'tarea con fecha visible', 'tareas con fecha visibles')} en tu calendario de Outlook`
    : 'Las tareas con fecha aparecen en tu calendario de Outlook';

  if (openTaskId) refreshDetail();
}

function byDueDate(a, b) {
  if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date) || (a.created_at || '').localeCompare(b.created_at || '');
  if (a.due_date) return -1;
  if (b.due_date) return 1;
  return (b.created_at || '').localeCompare(a.created_at || '');
}

// Agenda agrupada por urgencia (P3)
function renderAgenda(pending, doneMonthCount, enteringId) {
  const groups = [
    { name: 'Vencidas', cls: 'overdue', items: pending.filter((t) => urgency(t) === 'overdue') },
    { name: 'Esta semana', items: pending.filter((t) => urgency(t) === 'soon') },
    { name: 'Más adelante', items: pending.filter((t) => urgency(t) === 'later') },
    { name: 'Sin fecha', items: pending.filter((t) => urgency(t) === 'undated') },
  ];
  const out = [];
  for (const g of groups) {
    if (!g.items.length) continue;
    const head = el('h2', 'group-head' + (g.cls ? ' ' + g.cls : ''));
    head.append(el('span', null, g.name), el('span', null, g.items.length));
    const ul = el('ul', 'group');
    ul.append(...g.items.map((t) => taskRow(t, t.id === enteringId)));
    out.push(head, ul);
  }
  $('groups').replaceChildren(...out);
  const empty = pending.length === 0;
  $('empty-agenda').hidden = !empty;
  document.querySelector('.agenda-layout').hidden = empty;
  $('empty-done-month').textContent = doneMonthCount ? `${plural(doneMonthCount, 'hecha', 'hechas')} este mes` : '';
}

function taskRow(task, entering = false) {
  const u = urgency(task);
  const li = el('li', 'task' + (task.done ? ' is-done' : '') + (entering ? ' entering' : ''));
  li.dataset.id = task.id;

  const check = el('button', 'check ' + u + (task.done ? ' checked' : ''));
  check.type = 'button';
  check.innerHTML = SVG_CHECK;
  check.setAttribute('role', 'checkbox');
  check.setAttribute('aria-checked', String(!!task.done));
  check.setAttribute('aria-label', (task.done ? 'Marcar como pendiente: ' : 'Marcar como hecha: ') + task.title);
  check.addEventListener('click', (e) => {
    e.stopPropagation();
    if (task.done) return setDone(task, false);
    check.classList.add('checked');
    li.classList.add('leaving');
    setTimeout(() => setDone(task, true), 220);
  });

  const body = el('div', 'task-body');
  body.append(el('span', 'task-title', task.title));
  if (task.done) {
    const late = lateness(task);
    const time = task.done_at ? new Date(task.done_at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }) : '';
    const when = dayOf(task.done_at || Date.now()).getTime() >= addDays(today(), -1).getTime() ? time : shortDate(dayOf(task.done_at));
    const verdict = late == null ? 'sin fecha' : late <= 0 ? 'a tiempo' : `${plural(late, 'día', 'días')} tarde`;
    body.append(el('span', 'task-meta' + (late > 0 ? ' overdue' : late != null ? ' done' : ''), `${when} · ${verdict}`));
  } else {
    body.append(el('span', 'task-meta' + (u === 'overdue' ? ' overdue' : u === 'soon' ? ' soon' : ''), dueMeta(task)));
  }

  li.append(check, body);
  li.tabIndex = 0;
  li.setAttribute('aria-label', task.title);
  li.addEventListener('click', () => openDetail(task.id));
  li.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === li) openDetail(task.id); });
  return li;
}

// Hechas (P7)
function renderDone(done, doneMonth) {
  const onTime = doneMonth.filter((t) => { const l = lateness(t); return l != null && l <= 0; }).length;
  $('done-month').textContent = doneMonth.length;
  $('done-month-text').textContent =
    `${doneMonth.length === 1 ? 'tarea completada' : 'tareas completadas'} este mes` + (onTime ? ` · ${onTime} a tiempo` : '');
  $('empty-done').hidden = done.length > 0;

  const t0 = today().getTime();
  const weekAgo = addDays(today(), -7).getTime();
  const buckets = [
    { name: 'Hoy', test: (d) => d >= t0 },
    { name: 'Ayer', test: (d) => d >= t0 - DAY && d < t0 },
    { name: 'Esta semana', test: (d) => d >= weekAgo && d < t0 - DAY },
    { name: 'Antes', test: (d) => d < weekAgo },
  ];
  const limit = showAllDone ? Infinity : 30;
  let shown = 0;
  const out = [];
  for (const b of buckets) {
    const items = done.filter((t) => b.test(dayOf(t.done_at || t.created_at).getTime()));
    if (!items.length || shown >= limit) continue;
    const visible = items.slice(0, limit - shown);
    shown += visible.length;
    const head = el('h2', 'group-head');
    head.append(el('span', null, b.name), el('span', null, items.length));
    const ul = el('ul', 'group');
    ul.append(...visible.map((t) => taskRow(t)));
    out.push(head, ul);
  }
  if (done.length > shown) {
    const more = el('button', 'more-btn', `Mostrar todas (${done.length})`);
    more.addEventListener('click', () => { showAllDone = true; render(); });
    out.push(more);
  }
  $('done-groups').replaceChildren(...out);
}

// =====================================================================
// Cronograma (3 meses)
// =====================================================================

function renderTimeline(container, pending, mini) {
  const start = addDays(today(), -7);
  const end = new Date(today().getFullYear(), today().getMonth() + 3, today().getDate() + 1);
  const span = end - start;
  const pct = (d) => Math.min(100, Math.max(0, ((d - start) / span) * 100));

  let dated = pending.filter((t) => t.due_date);
  if (mini) dated = dated.slice(0, 6);

  const box = el('div', 'timeline');
  const grid = el('div', 'tl-grid');
  const months = el('div', 'tl-months');
  const first = el('span', null, MESES[start.getMonth()]);
  first.style.left = '0%';
  months.append(first);
  for (let m = new Date(start.getFullYear(), start.getMonth() + 1, 1); m < end; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    const gl = el('i', 'gl');
    gl.style.left = pct(m) + '%';
    grid.append(gl);
    const label = el('span', null, MESES[m.getMonth()] + (m.getMonth() === 0 && !mini ? ' ' + String(m.getFullYear()).slice(2) : ''));
    label.style.left = pct(m) + '%';
    if (pct(m) > 6) months.append(label);
  }
  const now = el('i', 'today');
  now.style.left = pct(today()) + '%';
  grid.append(now);
  box.append(grid, months);

  for (const t of dated) {
    const due = parseDate(t.due_date);
    const n = daysUntil(t.due_date);
    const u = urgency(t);
    const created = t.created_at ? dayOf(t.created_at) : today();
    const row = el('div', 'tl-row');
    row.addEventListener('click', () => openDetail(t.id));

    const title = el('div', 'tl-title');
    title.append(
      el('span', null, t.title),
      el('span', 'tl-left' + (u === 'overdue' ? ' overdue' : u === 'soon' ? ' soon' : ''), n < 0 ? `${n} d` : n === 0 ? 'hoy' : `${n} d`),
    );

    const track = el('div', 'tl-track');
    const colorCls = u === 'overdue' ? ' overdue' : u === 'soon' ? ' soon' : '';
    if (n < 0) {
      const bar = el('i', 'tl-elapsed overdue');
      bar.style.left = pct(due) + '%';
      bar.style.width = Math.max(1, pct(today()) - pct(due)) + '%';
      const dia = el('i', 'tl-diamond overdue');
      dia.style.left = pct(due) + '%';
      track.append(bar, dia);
    } else {
      const from = created < start ? start : created > today() ? today() : created;
      const elapsed = el('i', 'tl-elapsed' + colorCls);
      elapsed.style.left = pct(from) + '%';
      elapsed.style.width = Math.max(0, pct(today()) - pct(from)) + '%';
      const remaining = el('i', 'tl-remaining');
      remaining.style.left = pct(today()) + '%';
      remaining.style.width = Math.max(0, pct(due) - pct(today())) + '%';
      track.append(elapsed, remaining);
      if (due < end) {
        const dia = el('i', 'tl-diamond' + colorCls);
        dia.style.left = pct(due) + '%';
        track.append(dia);
      }
    }
    if (n > 7 || due >= end) {
      const label = el('span', 'tl-date', shortDate(due) + (due >= end ? ' →' : ''));
      if (due >= end) label.classList.add('beyond');
      else { label.style.left = pct(due) + '%'; if (pct(due) > 72) label.classList.add('flip'); }
      track.append(label);
    }
    row.append(title, track);
    box.append(row);
  }

  if (!dated.length) box.append(el('div', 'tl-empty', 'Aún no tienes tareas pendientes con fecha límite.'));
  container.replaceChildren(box);
}

// =====================================================================
// Navegación (P2, P9)
// =====================================================================

function go(name) {
  if (!['agenda', 'cronograma', 'hechas'].includes(name)) name = 'agenda';
  view = name;
  for (const v of ['agenda', 'cronograma', 'hechas']) $('view-' + v).hidden = v !== name;
  document.querySelectorAll('[data-go]').forEach((b) => {
    if (b.classList.contains('tab') || b.classList.contains('side-link')) {
      if (b.dataset.go === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    }
  });
  $('app-view').dataset.view = name;
  const t = today();
  const end = new Date(t.getFullYear(), t.getMonth() + 3, t.getDate());
  $('page-title').textContent = { agenda: 'Agenda', cronograma: 'Cronograma', hechas: 'Hechas' }[name];
  $('page-overline').textContent = {
    agenda: `${DIAS[t.getDay()]} · ${t.getDate()} ${MESES[t.getMonth()]}`,
    cronograma: `${t.getDate()} ${MESES[t.getMonth()]} → ${end.getDate()} ${MESES[end.getMonth()]}`,
    hechas: MESES_L[t.getMonth()],
  }[name];
  localStorage.setItem('agenda-view', name);
  window.scrollTo({ top: 0 });
}
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-go]');
  if (g) return go(g.dataset.go);
  const a = e.target.closest('[data-action]');
  if (!a) return;
  if (a.dataset.action === 'logout') { closeSheets(); db.auth.signOut(); }
  if (a.dataset.action === 'account' || a.dataset.action === 'outlook') openAccount();
});
go(localStorage.getItem('agenda-view') || 'agenda');

// =====================================================================
// Barra de captura (P2) y selector de fecha (P6)
// =====================================================================

let captureDue = null;

function setCaptureDue(value) {
  captureDue = value || null;
  const chip = $('capture-date');
  chip.hidden = !captureDue;
  $('capture-date-btn').hidden = !!captureDue;
  if (captureDue) {
    chip.textContent = chipLabel(captureDue);
    chip.setAttribute('aria-label', 'Fecha límite: ' + chipLabel(captureDue) + '. Cambiar');
  }
}

function chipLabel(value) {
  const n = daysUntil(value);
  if (n === 0) return 'Hoy';
  if (n === 1) return 'Mañana';
  return shortDate(parseDate(value));
}

$('add-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('new-task');
  const title = input.value.trim();
  if (!title) return input.focus();
  const due = captureDue;
  input.value = '';
  setCaptureDue(null);
  input.focus();
  if (view === 'hechas') go('agenda');
  addTask(title, due);
});
$('capture-date-btn').addEventListener('click', () => openDatePicker(captureDue, setCaptureDue, 'Fecha límite'));
$('capture-date').addEventListener('click', () => openDatePicker(captureDue, setCaptureDue, 'Fecha límite'));

let picker = { value: null, onPick: null, month: null };

function quickDates() {
  const t = today();
  const friday = addDays(t, ((5 - t.getDay() + 7) % 7) || 7);
  const monday = addDays(t, ((1 - t.getDay() + 7) % 7) || 7);
  return [
    { label: 'Sin fecha', value: null },
    { label: 'Hoy', value: iso(t) },
    { label: 'Mañana', value: iso(addDays(t, 1)) },
    { label: 'Viernes', value: iso(friday) },
    { label: 'Próx. semana', value: iso(monday) },
  ];
}

function openDatePicker(value, onPick, heading) {
  picker = { value, onPick, month: value ? parseDate(value) : today() };
  picker.month = new Date(picker.month.getFullYear(), picker.month.getMonth(), 1);
  $('date-sheet-title').textContent = heading;
  renderPicker();
  openSheet('date-sheet');
}

function pick(value) {
  closeSheet('date-sheet');
  picker.onPick(value);
}

function renderPicker() {
  const chips = quickDates().map((q) => {
    const b = el('button', 'chip', q.label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(q.value === picker.value));
    b.addEventListener('click', () => pick(q.value));
    return b;
  });
  const quickValues = quickDates().map((q) => q.value);
  if (picker.value && !quickValues.includes(picker.value)) {
    const b = el('button', 'chip', shortDate(parseDate(picker.value)));
    b.setAttribute('aria-pressed', 'true');
    b.addEventListener('click', () => pick(picker.value));
    chips.push(b);
  }
  $('date-chips').replaceChildren(...chips);

  const m = picker.month;
  $('cal-title').textContent = `${MESES_L[m.getMonth()][0].toUpperCase()}${MESES_L[m.getMonth()].slice(1)} ${m.getFullYear()}`;
  const busy = new Set(tasks.filter((t) => !t.done && t.due_date && t.id !== openTaskId).map((t) => t.due_date.slice(0, 10)));
  const lead = (m.getDay() + 6) % 7;                 // semanas empiezan en lunes
  const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(el('span'));
  for (let d = 1; d <= days; d++) {
    const date = new Date(m.getFullYear(), m.getMonth(), d);
    const value = iso(date);
    const b = el('button', 'cal-day');
    b.type = 'button';
    b.append(el('span', null, d));
    if (date.getDay() === 0 || date.getDay() === 6) b.classList.add('weekend');
    if (date < today()) b.classList.add('past');
    if (value === iso(today())) b.classList.add('today');
    if (busy.has(value)) b.classList.add('has-tasks');
    if (value === picker.value) { b.classList.add('selected'); b.setAttribute('aria-pressed', 'true'); }
    b.setAttribute('aria-label', `${DIAS_L[date.getDay()]} ${d} de ${MESES_L[date.getMonth()]}` + (busy.has(value) ? ', con tareas' : ''));
    b.addEventListener('click', () => pick(value));
    cells.push(b);
  }
  $('cal-grid').replaceChildren(...cells);
}
$('cal-prev').addEventListener('click', () => { picker.month = new Date(picker.month.getFullYear(), picker.month.getMonth() - 1, 1); renderPicker(); });
$('cal-next').addEventListener('click', () => { picker.month = new Date(picker.month.getFullYear(), picker.month.getMonth() + 1, 1); renderPicker(); });

// =====================================================================
// Detalle de tarea (P5)
// =====================================================================

let openTaskId = null;
const current = () => tasks.find((t) => t.id === openTaskId);

function openDetail(id) {
  openTaskId = id;
  refreshDetail(true);
  openSheet('detail-sheet');
  autosize($('detail-title'));
}

function refreshDetail(force = false) {
  const t = current();
  if (!t || pendingDeletes.has(t.id)) { if (!$('detail-sheet').hidden) closeSheet('detail-sheet'); return; }
  const u = urgency(t);
  const pill = $('detail-status');
  pill.className = 'status-pill ' + (u === 'later' || u === 'undated' ? '' : u);
  if (t.done) {
    const l = lateness(t);
    pill.textContent = 'Hecha' + (l == null ? '' : l <= 0 ? ' · a tiempo' : ` · ${plural(l, 'día', 'días')} tarde`);
  } else if (!t.due_date) pill.textContent = 'Pendiente · sin fecha';
  else {
    const n = daysUntil(t.due_date);
    pill.textContent = n < 0 ? `Vencida · hace ${plural(-n, 'día', 'días')}` : n === 0 ? 'Vence hoy' : n === 1 ? 'Vence mañana' : `Pendiente · en ${n} días`;
  }

  const title = $('detail-title');
  if (force || document.activeElement !== title) { title.value = t.title; autosize(title); }

  if (t.due_date) {
    const d = parseDate(t.due_date);
    $('detail-date-text').textContent = `${DIAS_L[d.getDay()]} ${d.getDate()} de ${MESES_L[d.getMonth()]}, ${d.getFullYear()}`;
  } else $('detail-date-text').textContent = 'Sin fecha';

  const showProgress = !!t.due_date && !t.done && t.created_at;
  $('detail-progress').hidden = !showProgress;
  if (showProgress) {
    const created = dayOf(t.created_at);
    const due = parseDate(t.due_date);
    const total = Math.max(1, Math.round((due - created) / DAY));
    const passed = Math.round((today() - created) / DAY);
    const p = Math.min(100, Math.max(0, (passed / total) * 100));
    $('progress-start').textContent = `Creada ${shortDate(created)}`;
    $('progress-count').textContent = passed > total ? `${plural(passed - total, 'día', 'días')} de retraso` : `${passed} de ${total} días`;
    $('progress-fill').style.width = p + '%';
    $('progress-fill').className = 'progress-fill' + (u === 'overdue' ? ' overdue' : u === 'soon' ? ' soon' : '');
    $('progress-now').style.left = p + '%';
  }
  $('detail-outlook').hidden = !t.due_date || t.done;

  const toggle = $('detail-toggle');
  toggle.className = 'btn ' + (t.done ? 'btn-secondary' : 'btn-primary');
  toggle.innerHTML = t.done
    ? 'Marcar como pendiente'
    : '<svg class="icon icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4 4 9-9.5"/></svg>Marcar como hecha';
}

function autosize(t) {
  if (!t.offsetParent) return;           // todavía oculto: se mide al abrir
  t.style.height = 'auto';
  t.style.height = t.scrollHeight + 'px';
}

function saveTitle() {
  const t = current();
  if (!t) return;
  const value = $('detail-title').value.replace(/\s+/g, ' ').trim();
  if (!value) { $('detail-title').value = t.title; return; }
  if (value !== t.title) updateTask(t, { title: value }, 'cambiar el nombre');
}
$('detail-title').addEventListener('input', (e) => autosize(e.target));
$('detail-title').addEventListener('blur', saveTitle);
$('detail-title').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
});
$('detail-date').addEventListener('click', () => {
  const t = current();
  if (!t) return;
  openDatePicker(t.due_date ? t.due_date.slice(0, 10) : null, (value) => {
    const fresh = current();
    if (fresh && value !== (fresh.due_date || null)) updateTask(fresh, { due_date: value }, 'cambiar la fecha');
  }, 'Cambiar fecha límite');
});
$('detail-toggle').addEventListener('click', () => {
  const t = current();
  if (!t) return;
  closeSheet('detail-sheet');
  setDone(t, !t.done);
});
$('detail-delete').addEventListener('click', () => {
  const t = current();
  if (!t) return;
  closeSheet('detail-sheet');
  deleteTask(t);
});

// =====================================================================
// Cuenta y enlace para Outlook
// =====================================================================

function openAccount() {
  openSheet('account-sheet');
  loadOutlookLink();
}

async function loadOutlookLink() {
  let { data, error } = await db.from('calendar_feeds').select('token').maybeSingle();
  if (!error && !data) ({ data, error } = await db.from('calendar_feeds').insert({}).select('token').single());
  $('outlook-url').value = error
    ? 'No se pudo cargar el enlace. Revisa tu conexión.'
    : `${SUPABASE_URL}/functions/v1/calendario?token=${data.token}`;
}
$('copy-outlook').addEventListener('click', async () => {
  const url = $('outlook-url').value;
  try { await navigator.clipboard.writeText(url); } catch { $('outlook-url').select(); document.execCommand('copy'); }
  $('copy-outlook').textContent = '¡Copiado!';
  setTimeout(() => ($('copy-outlook').textContent = 'Copiar'), 2000);
});

// =====================================================================
// Hojas inferiores
// =====================================================================

const sheetStack = [];
let lastFocus = null;

function openSheet(id) {
  if (!sheetStack.length) lastFocus = document.activeElement;
  sheetStack.filter((s) => s !== id).forEach((s) => ($(s).hidden = true));
  if (!sheetStack.includes(id)) sheetStack.push(id);
  $(id).hidden = false;
  $('sheet-backdrop').hidden = false;
  const focusable = $(id).querySelector('[aria-pressed="true"], .close-btn');
  focusable?.focus({ preventScroll: true });
}

function closeSheet(id) {
  if (id === 'detail-sheet' && document.activeElement === $('detail-title')) saveTitle();
  const i = sheetStack.indexOf(id);
  if (i >= 0) sheetStack.splice(i, 1);
  $(id).hidden = true;
  if (id === 'detail-sheet') openTaskId = null;
  const below = sheetStack[sheetStack.length - 1];
  if (below) { $(below).hidden = false; if (below === 'detail-sheet') refreshDetail(); return; }
  $('sheet-backdrop').hidden = true;
  lastFocus?.focus?.({ preventScroll: true });
}

function closeSheets() { [...sheetStack].reverse().forEach(closeSheet); }

$('sheet-backdrop').addEventListener('click', () => closeSheet(sheetStack[sheetStack.length - 1]));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeSheet(b.closest('.sheet').id)));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sheetStack.length) closeSheet(sheetStack[sheetStack.length - 1]);
});

// =====================================================================
// Avisos (P4)
// =====================================================================

let toastTimer = null;
let toastUndo = null;

function showToast(text, { icon = null, onUndo = null, duration = 5000 } = {}) {
  clearTimeout(toastTimer);
  $('toast-text').textContent = text;
  const ic = $('toast-icon');
  ic.className = 'toast-icon' + (icon === 'ok' ? ' ok' : icon === 'err' ? ' err' : '');
  ic.innerHTML = icon === 'ok' ? SVG_CHECK : icon === 'err' ? SVG_ALERT
    : icon === 'trash' ? '<svg class="icon icon-sm" viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>' : '';
  toastUndo = onUndo;
  $('toast-action').hidden = !onUndo;
  $('toast').hidden = false;
  $('toast').style.animation = 'none';
  void $('toast').offsetWidth;
  $('toast').style.animation = '';
  toastTimer = setTimeout(hideToast, duration);
}
function hideToast() { $('toast').hidden = true; toastUndo = null; }
$('toast-action').addEventListener('click', () => {
  const undo = toastUndo;
  hideToast();
  undo?.();
});

function showError(what, error) {
  const detail = error?.message || error?.code || (navigator.onLine ? '' : 'sin conexión');
  showToast(`${what}.${detail ? ' Detalle: ' + detail : ''}`, { icon: 'err', duration: 8000 });
}

// =====================================================================
// Instalable (PWA)
// =====================================================================

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

// Refrescar fechas relativas ("hoy", "en 2 días") si la app queda abierta pasada la medianoche.
let lastDay = iso(today());
setInterval(() => { if (iso(today()) !== lastDay) { lastDay = iso(today()); go(view); render(); } }, 60000);

init();
