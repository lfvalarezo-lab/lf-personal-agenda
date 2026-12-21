import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const $ = (id) => document.getElementById(id);
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let tasks = [];
let channel = null;

// ---------- Sesión ----------

async function init() {
  const { data } = await db.auth.getSession();
  showView(data.session);
  db.auth.onAuthStateChange((_event, session) => showView(session));
}

function showView(session) {
  $('login-view').hidden = !!session;
  $('app-view').hidden = !session;
  if (session) {
    loadTasks();
    subscribe();
  } else {
    tasks = [];
    if (channel) { db.removeChannel(channel); channel = null; }
  }
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('login-error').hidden = true;
  const { error } = await db.auth.signInWithPassword({
    email: $('email').value.trim(),
    password: $('password').value,
  });
  if (error) {
    $('login-error').textContent = 'No se pudo entrar: revisa tu correo y contraseña.';
    $('login-error').hidden = false;
  }
});

$('logout').addEventListener('click', () => db.auth.signOut());

// ---------- Tareas ----------

async function loadTasks() {
  const { data, error } = await db
    .from('tasks')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) return showStatus('No se pudieron cargar las tareas. Detalle: ' + (error.message || error.code || 'sin conexión'));
  showStatus('');
  tasks = data;
  render();
}

$('add-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const input = $('new-task');
  const title = input.value.trim();
  if (!title) return;
  input.value = '';
  input.focus();
  const dueValue = $('new-due').value;
  setNewDue('');

  const due = dueValue || null;
  const row = due ? { title, due_date: due } : { title };
  const { data, error } = await db.from('tasks').insert(row).select().single();
  if (error) {
    input.value = title;
    setNewDue(dueValue);
    return showStatus('No se pudo guardar. Detalle: ' + (error.message || error.code || 'sin conexión'));
  }
  upsertLocal(data);
});

async function toggleTask(task) {
  const done = !task.done;
  upsertLocal({ ...task, done, done_at: done ? new Date().toISOString() : null });
  const { error } = await db
    .from('tasks')
    .update({ done, done_at: done ? new Date().toISOString() : null })
    .eq('id', task.id);
  if (error) { showStatus('No se pudo actualizar.'); loadTasks(); }
}

async function setDueDate(task, due) {
  upsertLocal({ ...task, due_date: due });
  const { error } = await db.from('tasks').update({ due_date: due }).eq('id', task.id);
  if (error) { showStatus('No se pudo cambiar la fecha. Detalle: ' + error.message); loadTasks(); }
}

async function deleteTask(task) {
  if (!confirm(`¿Borrar "${task.title}"?`)) return;
  tasks = tasks.filter((t) => t.id !== task.id);
  render();
  const { error } = await db.from('tasks').delete().eq('id', task.id);
  if (error) { showStatus('No se pudo borrar.'); loadTasks(); }
}

function upsertLocal(task) {
  const i = tasks.findIndex((t) => t.id === task.id);
  if (i >= 0) tasks[i] = task; else tasks.unshift(task);
  render();
}

// ---------- Sincronización entre dispositivos ----------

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

// Al volver a la app (por ejemplo, desbloquear el celular), recargar.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !$('app-view').hidden) loadTasks();
});

// ---------- Pantalla ----------

function render() {
  const pending = tasks.filter((t) => !t.done).sort(byDueDate);
  const done = tasks
    .filter((t) => t.done)
    .sort((a, b) => (b.done_at || '').localeCompare(a.done_at || ''));

  $('pending').replaceChildren(...pending.map(taskItem));
  $('done').replaceChildren(...done.map(taskItem));
  $('pending-count').textContent = pending.length ? `(${pending.length})` : '';
  $('done-count').textContent = done.length ? `(${done.length})` : '';
  $('empty').hidden = pending.length > 0;
  renderTimeline(pending);
}

// Primero las que tienen fecha (la más cercana arriba), luego las "sin fecha".
function byDueDate(a, b) {
  if (a.due_date && b.due_date) return a.due_date.localeCompare(b.due_date);
  if (a.due_date) return -1;
  if (b.due_date) return 1;
  return (b.created_at || '').localeCompare(a.created_at || '');
}

function taskItem(task) {
  const li = document.createElement('li');
  li.className = 'task' + (task.done ? ' done' : '');

  const check = document.createElement('input');
  check.type = 'checkbox';
  check.checked = task.done;
  check.setAttribute('aria-label', 'Marcar como hecha');
  check.addEventListener('change', () => toggleTask(task));

  const body = document.createElement('div');
  body.className = 'body';
  const title = document.createElement('span');
  title.className = 'title';
  title.textContent = task.title;
  body.append(title);
  if (!task.done) body.append(dueChip(task));

  const del = document.createElement('button');
  del.className = 'delete';
  del.textContent = '✕';
  del.setAttribute('aria-label', 'Borrar');
  del.addEventListener('click', () => deleteTask(task));

  li.append(check, body, del);
  return li;
}

// ---------- Fechas ----------

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DAY = 86400000;

// "2027-01-26" -> fecha local (sin corrimientos por zona horaria)
function parseDate(str) {
  const [y, m, d] = str.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}
function today() {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
}
function daysUntil(str) {
  return Math.round((parseDate(str) - today()) / DAY);
}
function shortDate(str) {
  const d = parseDate(str);
  const sameYear = d.getFullYear() === today().getFullYear();
  return `${d.getDate()} ${MESES[d.getMonth()]}` + (sameYear ? '' : ` ${d.getFullYear()}`);
}
function dueText(str) {
  const n = daysUntil(str);
  if (n < 0) return `Vencida · ${shortDate(str)}`;
  if (n === 0) return 'Hoy';
  if (n === 1) return 'Mañana';
  if (n < 7) return `En ${n} días · ${shortDate(str)}`;
  return shortDate(str);
}
function urgency(str) {
  const n = daysUntil(str);
  if (n < 0) return 'overdue';
  if (n <= 7) return 'soon';
  if (n <= 30) return 'month';
  return 'later';
}

// Etiqueta de fecha de cada tarea; al tocarla se abre el calendario para cambiarla.
function dueChip(task) {
  const wrap = document.createElement('label');
  wrap.className = 'due ' + (task.due_date ? urgency(task.due_date) : 'none');
  wrap.textContent = task.due_date ? '📅 ' + dueText(task.due_date) : '📅 Sin fecha';
  wrap.title = 'Cambiar fecha límite';

  const picker = document.createElement('input');
  picker.type = 'date';
  picker.value = task.due_date || '';
  picker.addEventListener('change', () => setDueDate(task, picker.value || null));
  wrap.append(picker);
  wrap.addEventListener('click', (e) => {
    if (e.target !== picker && picker.showPicker) { e.preventDefault(); try { picker.showPicker(); } catch {} }
  });

  if (!task.due_date) return wrap;
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'clear-due';
  clear.textContent = 'quitar fecha';
  clear.addEventListener('click', () => setDueDate(task, null));
  const box = document.createElement('div');
  box.className = 'due-box';
  box.append(wrap, clear);
  return box;
}

// Selector de fecha al crear una tarea
function setNewDue(value) {
  $('new-due').value = value;
  $('no-date').classList.toggle('active', !value);
}
$('new-due').addEventListener('change', () => setNewDue($('new-due').value));
$('no-date').addEventListener('click', () => setNewDue(''));

// ---------- Línea de tiempo (próximos 3 meses) ----------

function renderTimeline(pending) {
  const start = new Date(today().getTime() - 7 * DAY);           // una semana atrás, para ver lo vencido
  const end = new Date(today().getFullYear(), today().getMonth() + 3, today().getDate() + 1);
  const span = end - start;
  const pct = (d) => Math.min(100, Math.max(0, ((d - start) / span) * 100));

  const dated = pending.filter((t) => t.due_date);
  const undated = pending.length - dated.length;
  const el = $('timeline');
  el.replaceChildren();

  // Encabezado con los meses
  const head = document.createElement('div');
  head.className = 'tl-row tl-head';
  head.append(document.createElement('div'));
  const months = document.createElement('div');
  months.className = 'tl-track';
  for (let m = new Date(start.getFullYear(), start.getMonth() + 1, 1); m < end; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    const tick = document.createElement('span');
    tick.className = 'tl-month';
    tick.style.left = pct(m) + '%';
    tick.textContent = MESES[m.getMonth()] + (m.getMonth() === 0 ? ' ' + m.getFullYear() : '');
    months.append(tick);
  }
  head.append(months);
  el.append(head);

  for (const t of dated) {
    const due = parseDate(t.due_date);
    const created = t.created_at ? new Date(t.created_at) : today();
    const row = document.createElement('div');
    row.className = 'tl-row';

    const label = document.createElement('div');
    label.className = 'tl-label';
    label.textContent = t.title;
    label.title = t.title;

    const track = document.createElement('div');
    track.className = 'tl-track';

    const bar = document.createElement('div');
    bar.className = 'tl-bar ' + urgency(t.due_date);
    const from = due < today() ? due : new Date(Math.max(created, start));
    const to = due < today() ? today() : due;
    bar.style.left = pct(from) + '%';
    bar.style.width = Math.max(0.8, pct(to) - pct(from)) + '%';
    if (due > end) bar.classList.add('beyond');

    const tag = document.createElement('span');
    tag.className = 'tl-tag';
    tag.textContent = due > end ? `→ ${due.getDate()} ${MESES[due.getMonth()]}` : dueText(t.due_date);
    tag.style.left = pct(to) + '%';
    if (due > end) tag.classList.add('inside');
    else if (pct(to) > 75) tag.classList.add('left');

    track.append(bar, tag);
    row.append(label, track);
    el.append(row);
  }

  // Línea de "hoy"
  const now = document.createElement('div');
  now.className = 'tl-today';
  now.style.setProperty('--x', pct(today()));
  now.innerHTML = '<span>hoy</span>';
  el.append(now);

  const notes = [];
  if (!dated.length) notes.push('Aún no tienes tareas pendientes con fecha límite.');
  if (undated) notes.push(`${undated} ${undated === 1 ? 'tarea sin fecha no aparece' : 'tareas sin fecha no aparecen'} aquí.`);
  $('timeline-note').textContent = notes.join(' ');
}

// Pestañas Lista / Línea de tiempo
function showTab(name) {
  $('tab-list').classList.toggle('active', name === 'list');
  $('tab-timeline').classList.toggle('active', name === 'timeline');
  $('list-view').hidden = name !== 'list';
  $('timeline-view').hidden = name !== 'timeline';
  localStorage.setItem('agenda-tab', name);
}
$('tab-list').addEventListener('click', () => showTab('list'));
$('tab-timeline').addEventListener('click', () => showTab('timeline'));
showTab(localStorage.getItem('agenda-tab') || 'list');

// ---------- Enlace para Outlook ----------

async function loadOutlookLink() {
  let { data, error } = await db.from('calendar_feeds').select('token').maybeSingle();
  if (!error && !data) ({ data, error } = await db.from('calendar_feeds').insert({}).select('token').single());
  $('outlook-url').value = error
    ? 'Aún no está activado (falta correr supabase/03_calendario.sql).'
    : `${SUPABASE_URL}/functions/v1/calendario?token=${data.token}`;
}
$('toggle-outlook').addEventListener('click', () => {
  const panel = $('outlook-panel');
  panel.hidden = !panel.hidden;
  if (!panel.hidden) loadOutlookLink();
});
$('copy-outlook').addEventListener('click', async () => {
  const url = $('outlook-url').value;
  try { await navigator.clipboard.writeText(url); } catch { $('outlook-url').select(); document.execCommand('copy'); }
  $('copy-outlook').textContent = '¡Copiado!';
  setTimeout(() => ($('copy-outlook').textContent = 'Copiar'), 2000);
});

$('toggle-done').addEventListener('click', () => {
  $('done').hidden = !$('done').hidden;
});

function showStatus(msg) {
  $('status').textContent = msg;
  $('status').hidden = !msg;
}

// ---------- Instalable (PWA) ----------

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js');
}

init();
