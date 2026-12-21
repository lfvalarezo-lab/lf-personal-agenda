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

  const { data, error } = await db.from('tasks').insert({ title }).select().single();
  if (error) {
    input.value = title;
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
  const pending = tasks.filter((t) => !t.done);
  const done = tasks
    .filter((t) => t.done)
    .sort((a, b) => (b.done_at || '').localeCompare(a.done_at || ''));

  $('pending').replaceChildren(...pending.map(taskItem));
  $('done').replaceChildren(...done.map(taskItem));
  $('pending-count').textContent = pending.length ? `(${pending.length})` : '';
  $('done-count').textContent = done.length ? `(${done.length})` : '';
  $('empty').hidden = pending.length > 0;
}

function taskItem(task) {
  const li = document.createElement('li');
  li.className = 'task' + (task.done ? ' done' : '');

  const check = document.createElement('input');
  check.type = 'checkbox';
  check.checked = task.done;
  check.setAttribute('aria-label', 'Marcar como hecha');
  check.addEventListener('change', () => toggleTask(task));

  const title = document.createElement('span');
  title.className = 'title';
  title.textContent = task.title;

  const del = document.createElement('button');
  del.className = 'delete';
  del.textContent = '✕';
  del.setAttribute('aria-label', 'Borrar');
  del.addEventListener('click', () => deleteTask(task));

  li.append(check, title, del);
  return li;
}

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
